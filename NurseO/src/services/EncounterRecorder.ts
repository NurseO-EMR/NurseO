import { useSyncExternalStore } from "react";
import { type api, type RouterInputs } from "~/utils/api";
import { Announcement, broadcastAnnouncement } from "./AnnouncementService";

// Lives outside of React because every chart page remounts on navigation, and the recording has to keep going.
// Audio is uploaded while recording, so a crash or a closed tab only loses the last few seconds.
// The exception is a recording started from the login screen: it stays in the browser until a chart is opened,
// because the server needs to know the patient to pick the folder.

/** In order of preference. Older versions of Safari can only record mp4 */
const MIME_TYPES: MimeType[] = ["audio/webm;codecs=opus", "audio/mp4"]
const CHUNK_MS = 5000
const RETRY_DELAY_MS = 2000
const REQUEST_TIMEOUT_MS = 30_000
/** After the recording stops, how long to keep trying before telling the student it didn't save */
const GIVE_UP_AFTER_MS = 60_000

type ApiClient = ReturnType<typeof api.useUtils>["client"]
type MimeType = RouterInputs["emr"]["student_startRecording"]["mimeType"]

type RecorderState = {
    status: "idle" | "starting" | "recording" | "saving" | "failed"
    /** The last upload failed. The audio is kept in memory and retried */
    isUploadDelayed: boolean
}

type OpenPatient = { id: number, name: string }

type Recording = {
    client: ApiClient
    /** Null until the server has a file for it */
    id: string | null
    /** Null until a chart is opened */
    patient: OpenPatient | null
    mimeType: MimeType
    startedAt: number
    recorder: MediaRecorder
    /** Audio that is not on the server yet */
    queue: Blob[]
    savedBytes: number
    uploading: Promise<void> | null
    stoppedAt: number | null
    /** Resolves when the recording is saved, or when we gave up */
    finished: Promise<void>
}

const idleState: RecorderState = { status: "idle", isUploadDelayed: false }
let state = idleState
let current: Recording | null = null
let openPatient: OpenPatient | null = null
let isStartCancelled = false
const listeners = new Set<() => void>()

export function useEncounterRecorder() {
    return useSyncExternalStore(subscribe, () => state, () => idleState)
}

export async function startRecording(client: ApiClient) {
    if (state.status !== "idle") return
    isStartCancelled = false
    setState({ ...idleState, status: "starting" })

    let stream: MediaStream | null = null
    try {
        stream = await openMicrophone()
        const mimeType = MIME_TYPES.find(type => MediaRecorder.isTypeSupported(type))
        if (!mimeType) throw new Error("this browser can't record audio, please use a recent version of Chrome, Edge, Firefox or Safari")

        // The student left the chart while the browser was asking for permission
        if (isStartCancelled) {
            closeMicrophone(stream)
            setState(idleState)
            return
        }

        record(client, stream, mimeType)
    } catch (e) {
        if (stream) closeMicrophone(stream)
        setState(idleState)
        broadcastAnnouncement("Recording did not start: " + describeError(e), Announcement.error)
    }
}

/** Call this when the student moves to another page or patient. patient is null when no chart is open.
 * A recording belongs to one patient: it takes the first chart that is opened, and ends when that chart is closed */
export function onPageChange(isInEMR: boolean, patient: OpenPatient | null) {
    const isChartClosed = openPatient !== null && openPatient.id !== patient?.id
    openPatient = patient

    if (!isInEMR || isChartClosed) void stopRecording()
    else if (current?.recorder.state === "recording" && current.patient === null && patient !== null) {
        current.patient = patient
        upload(current).catch(() => undefined)
    }
}

/** Safe to call when nothing is being recorded */
export async function stopRecording() {
    isStartCancelled = true
    if (!current) return
    if (current.recorder.state !== "inactive") current.recorder.stop()
    await current.finished
}

export async function retrySaving() {
    if (state.status !== "failed" || !current) return
    current.stoppedAt = Date.now()
    current.finished = save(current)
    await current.finished
}

export function discardUnsaved() {
    if (state.status !== "failed") return
    current = null
    setState(idleState)
}

function record(client: ApiClient, stream: MediaStream, mimeType: MimeType) {
    const recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 64_000 })
    let resolveFinished: () => void

    const recording: Recording = {
        client, id: null, patient: openPatient, mimeType, startedAt: Date.now(),
        recorder, queue: [], savedBytes: 0, uploading: null, stoppedAt: null,
        finished: new Promise(resolve => resolveFinished = resolve)
    }

    recorder.ondataavailable = ({ data }) => {
        if (data.size === 0) return
        recording.queue.push(data)
        // If this fails for good then save() is waiting on the same upload and reports it
        upload(recording).catch(() => undefined)
    }

    // Also runs if the microphone gets unplugged
    recorder.onstop = () => {
        closeMicrophone(stream)
        recording.stoppedAt = Date.now()
        void save(recording).then(resolveFinished)
    }

    recorder.start(CHUNK_MS)
    current = recording
    setState({ status: "recording", isUploadDelayed: false })
}

async function save(recording: Recording) {
    setState({ ...state, status: "saving" })
    try {
        await upload(recording)
        // The audio is safe at this point. If this fails, the server notices by itself after a while that the recording ended
        if (recording.id) await recording.client.emr.student_finishRecording
            .mutate({ recordingId: recording.id }, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) }).catch(() => undefined)
        current = null
        setState(idleState)
        broadcastAnnouncement("Recording saved", Announcement.success)
    } catch {
        setState({ ...state, status: "failed", isUploadDelayed: false })
    }
}

/** Sends the queued audio in order. Only one upload runs at a time, calling it again joins the one that is running */
function upload(recording: Recording) {
    recording.uploading ??= (async () => {
        // Started from the login screen and no chart was opened yet
        if (recording.patient === null && recording.stoppedAt === null) return

        recording.id ??= await createOnServer(recording)
        const id = recording.id
        for (let audio = recording.queue[0]; audio; audio = recording.queue[0]) {
            const chunk = { recordingId: id, offset: recording.savedBytes, audioBase64: await convertToBase64(audio) }
            await withRetry(recording, signal => recording.client.emr.student_saveRecordingChunk.mutate(chunk, { signal }))
            recording.queue.shift()
            recording.savedBytes += audio.size
        }
    })().finally(() => recording.uploading = null)
    return recording.uploading
}

async function createOnServer(recording: Recording) {
    return await withRetry(recording, signal => recording.client.emr.student_startRecording.mutate({
        patientName: recording.patient?.name ?? null,
        patientId: recording.patient?.id ?? null,
        startedMsAgo: Date.now() - recording.startedAt,
        mimeType: recording.mimeType
    }, { signal }))
}

async function withRetry<T>(recording: Recording, send: (signal: AbortSignal) => Promise<T>) {
    while (true) {
        try {
            const result = await send(AbortSignal.timeout(REQUEST_TIMEOUT_MS))
            if (state.isUploadDelayed) setState({ ...state, isUploadDelayed: false })
            return result
        } catch (e) {
            if (recording.stoppedAt && Date.now() - recording.stoppedAt > GIVE_UP_AFTER_MS) throw e
            if (!state.isUploadDelayed) setState({ ...state, isUploadDelayed: true })
            await new Promise(resolve => setTimeout(resolve, RETRY_DELAY_MS))
        }
    }
}

/** tRPC sends JSON, which can't hold raw audio */
function convertToBase64(audio: Blob) {
    return new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve((reader.result as string).split(",").pop() ?? "")
        reader.onerror = () => reject(reader.error ?? new Error("Could not read the audio"))
        reader.readAsDataURL(audio)
    })
}

async function openMicrophone() {
    // Browsers hide the microphone completely on plain http, except on localhost
    if (!window.isSecureContext) throw new Error("the microphone only works when NurseO is opened with https")
    if (!navigator.mediaDevices || typeof MediaRecorder === "undefined") throw new Error("this browser can't record audio")

    // Echo and noise filters are made for one person on a call, and can erase people who are further away from the microphone
    return await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: true }
    })
}

function closeMicrophone(stream: MediaStream) {
    stream.getTracks().forEach(track => track.stop())
}

function describeError(e: unknown) {
    if (e instanceof DOMException && e.name === "NotAllowedError") return "please allow NurseO to use the microphone in your browser"
    if (e instanceof DOMException && e.name === "NotFoundError") return "no microphone was found"
    return e instanceof Error ? e.message : String(e)
}

function subscribe(listener: () => void) {
    listeners.add(listener)
    return () => { listeners.delete(listener) }
}

function setState(newState: RecorderState) {
    state = newState
    if (state.status === "idle") window.removeEventListener("beforeunload", warnBeforeLeaving)
    else window.addEventListener("beforeunload", warnBeforeLeaving)
    listeners.forEach(listener => listener())
}

function warnBeforeLeaving(e: BeforeUnloadEvent) {
    e.preventDefault()
}
