import Link from "next/link"
import { useParams } from "next/navigation"
import { type RefObject, useContext, useEffect, useRef, useState } from "react"
import { Button } from "~/components/common/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/common/ui/card"
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "~/components/common/ui/table"
import AllergyCard from "~/components/EMR/Dashboard/Card/AllergyCard"
import ReportCard from "~/components/EMR/Dashboard/Card/Card"
import { ChiefComplaintCard } from "~/components/EMR/Dashboard/Card/ChiefComplaint"
import HistoryCard from "~/components/EMR/Dashboard/Card/HistoryCard"
import SocialHistoryCard from "~/components/EMR/Dashboard/Card/SocialHistory"
import EncounterCard from "~/components/Grad/EncounterCard"
import { Announcement, broadcastAnnouncement } from "~/services/AnnouncementService"
import { GlobalContext } from "~/services/State"
import { signInState } from "~/types/flags"
import { api, type RouterOutputs } from "~/utils/api"
import PageView from "../_PageView"

type Encounter = RouterOutputs["admin"]["getEncounterRecording"]
type Draft = Encounter["drafts"][number]

/** Experimental: listen to an encounter, and compare the charts the AI models wrote from it */
export default function EncounterReviewPage() {
    const params = useParams()
    const recordingId = parseInt(params?.recordingId as string)
    const { data, error, refetch } = api.admin.getEncounterRecording.useQuery({ recordingId }, {
        enabled: !Number.isNaN(recordingId),
        refetchInterval: ({ state: { data } }) => data?.drafts.every(d => d.status === "done" || d.status === "failed") ? false : 5000
    })
    const retryDraft = api.admin.retryChartDraft.useMutation({
        onSuccess: () => void refetch(),
        onError: e => broadcastAnnouncement("Could not try again: " + e.message, Announcement.error)
    })
    const player = useRef<HTMLAudioElement>(null)

    const onTimeClickHandler = (time: string) => {
        if (!player.current) return
        player.current.currentTime = convertToSeconds(time)
        void player.current.play()
    }

    return (
        <PageView>
            <main className="mb-[8vh] mt-[12vh] w-[92vw]">
                <Link href="/nurseo_admin/encounters" className="underline underline-offset-4">All recordings</Link>
                {error ? <p role="alert" className="text-red">Could not load the recording: {error.message}</p> : null}
                {data ? <>
                    <Card className="sticky top-2 z-10 my-4">
                        <CardHeader className="pb-3">
                            <CardTitle>{data.patientName}</CardTitle>
                            <CardDescription>{data.recordedAt.toLocaleString()}. Select a time in a chart to hear that moment.</CardDescription>
                        </CardHeader>
                        <CardContent><RecordingPlayer recordingId={recordingId} player={player} /></CardContent>
                    </Card>

                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                        {data.drafts.map(draft => <DraftCard key={draft.id} draft={draft} onTimeClick={onTimeClickHandler} onRetry={draftId => retryDraft.mutate({ draftId })} />)}
                    </div>

                    {data.drafts.every(d => d.status === "done") ? <VoteCard key={recordingId} recordingId={recordingId} drafts={data.drafts} onVoted={() => void refetch()} /> : null}
                </> : null}
            </main>
        </PageView>
    )
}

function RecordingPlayer({ recordingId, player }: { recordingId: number, player: RefObject<HTMLAudioElement> }) {
    const { client } = api.useUtils()
    const [url, setUrl] = useState<string | null>(null)
    const [message, setMessage] = useState("Loading the recording")

    useEffect(() => {
        let isClosed = false
        let newUrl: string | null = null
        const load = async () => {
            const pieces: Uint8Array<ArrayBuffer>[] = []
            for (let offset = 0; ;) {
                const piece = await client.admin.getRecordingAudio.query({ recordingId, offset })
                if (isClosed) return
                if (piece.size === 0) return setMessage("The recording is empty")
                pieces.push(Uint8Array.from(atob(piece.audioBase64), c => c.charCodeAt(0)))
                offset = piece.nextOffset
                if (offset >= piece.size) {
                    newUrl = URL.createObjectURL(new Blob(pieces, { type: piece.mimeType }))
                    return setUrl(newUrl)
                }
                setMessage(`Loading the recording (${Math.round(100 * offset / piece.size)}%)`)
            }
        }
        load().catch(e => { if (!isClosed) setMessage("Could not load the recording: " + (e instanceof Error ? e.message : String(e))) })
        return () => {
            isClosed = true
            if (newUrl) URL.revokeObjectURL(newUrl)
        }
    }, [client, recordingId])

    // Browsers leave the length out of the files they record. Jumping past the end makes the player work it out
    const onLoadedHandler = (audio: HTMLAudioElement) => {
        if (audio.duration !== Infinity) return
        audio.addEventListener("durationchange", () => audio.currentTime = 0, { once: true })
        audio.currentTime = Number.MAX_SAFE_INTEGER
    }

    if (!url) return <p role="status">{message}</p>
    return <audio ref={player} src={url} controls className="w-full" onLoadedMetadata={e => onLoadedHandler(e.currentTarget)} />
}

type DraftCardProps = {
    draft: Draft
    onTimeClick: (time: string) => void
    onRetry: (draftId: number) => void
}

function DraftCard({ draft, onTimeClick, onRetry }: DraftCardProps) {
    return (
        <Card>
            <CardHeader>
                <CardTitle>{draft.name}</CardTitle>
            </CardHeader>
            <CardContent>
                {draft.status === "recording" || draft.status === "waiting" ? <p>Not started yet.</p> : null}
                {draft.status === "processing" ? <p role="status">Writing the chart. This page updates by itself.</p> : null}
                {draft.status === "failed" ? <div role="alert">
                    <p className="mb-3 break-words text-red">{draft.error ?? "The server restarted before the chart was done."}</p>
                    <Button size="sm" onClick={() => onRetry(draft.id)}>Try Again</Button>
                </div> : null}
                {draft.additions ? <>
                    <p>
                        This is what the AI added. Anything that was in the patient&apos;s chart already is not repeated here. <Link href={`/nurseo_admin/preview/${draft.patientId}`} target="_blank" className="underline underline-offset-4">Open the full chart</Link>
                    </p>
                    <AdditionsPreview additions={draft.additions} onTimeClick={onTimeClick} />
                </> : null}
            </CardContent>
        </Card>
    )
}

function AdditionsPreview({ additions, onTimeClick }: { additions: NonNullable<Draft["additions"]>, onTimeClick: (time: string) => void }) {
    const context = useContext(GlobalContext)
    return (
        // The cards can edit the patient that is open in the EMR. The edit buttons are hidden, and signing in as anonymous keeps them from saving anything
        <GlobalContext.Provider value={{ ...context, studentId: signInState.anonymousSignIn }}>
            <div className="[&_[aria-roledescription=Button]]:hidden">
                {additions.chiefComplaint ? <ChiefComplaintCard chiefComplaint={additions.chiefComplaint} /> : null}
                <EncounterCard notes={additions.notes} />
                {additions.allergies.length > 0 ? <AllergyCard allergies={additions.allergies} /> : null}
                {additions.medicalHistory.length > 0 ? <HistoryCard history={additions.medicalHistory} /> : null}
                {additions.socialHistory.length > 0 ? <SocialHistoryCard history={additions.socialHistory} /> : null}
                <ReportCard title="Vitals and Assessments">
                    <TableHeader>
                        <TableRow>
                            <TableHead>Report</TableHead>
                            <TableHead>Field</TableHead>
                            <TableHead>Value</TableHead>
                            <TableHead>Heard at</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {additions.studentReports.length === 0 ?
                            <TableRow><TableCell colSpan={4} className="text-center">No records found</TableCell></TableRow> :
                            additions.studentReports.map((r, i) =>
                                <TableRow key={i}>
                                    <TableCell>{r.setName}</TableCell>
                                    <TableCell>{r.fieldName}</TableCell>
                                    <TableCell className="font-medium">{r.value}</TableCell>
                                    <TableCell><button type="button" className="underline" aria-label={`Play from ${r.time}`} onClick={() => onTimeClick(r.time)}>{r.time}</button></TableCell>
                                </TableRow>)}
                    </TableBody>
                </ReportCard>
            </div>
        </GlobalContext.Provider>
    )
}

type VoteCardProps = {
    recordingId: number
    drafts: Draft[]
    onVoted: () => void
}

function VoteCard({ recordingId, drafts, onVoted }: VoteCardProps) {
    // Only the number of votes is saved, so it's up to the browser to remember who voted
    const storageKey = `votedOnRecording${recordingId}`
    const [hasVoted, setHasVoted] = useState(() => localStorage.getItem(storageKey) !== null)
    const vote = api.admin.voteForChartDraft.useMutation({
        onSuccess: () => {
            localStorage.setItem(storageKey, "true")
            setHasVoted(true)
            onVoted()
        },
        onError: e => broadcastAnnouncement("Could not save your vote: " + e.message, Announcement.error)
    })

    return (
        <Card className="mt-4">
            <CardHeader>
                <CardTitle>Which chart is better?</CardTitle>
                <CardDescription>{hasVoted ? "Thank you, your vote was counted." : "You can vote once, and can't change it afterwards."}</CardDescription>
            </CardHeader>
            <CardContent className="flex gap-4">
                {drafts.map(d => hasVoted ?
                    <p key={d.id}><span className="font-bold">{d.name}:</span> {d.votes} {d.votes === 1 ? "vote" : "votes"}</p> :
                    <Button key={d.id} disabled={vote.isPending} onClick={() => vote.mutate({ draftId: d.id })}>{d.name}</Button>)}
            </CardContent>
        </Card>
    )
}

/** "02:05" or "1:02:05" */
function convertToSeconds(time: string) {
    return time.split(":").reduce((total, part) => total * 60 + (parseInt(part) || 0), 0)
}
