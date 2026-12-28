import { createPartFromUri, FileState, GoogleGenAI, ThinkingLevel, type File as GeminiFile } from "@google/genai";
import { type Chart_Draft, type PrismaClient } from "@prisma/client";
import { TRPCError } from "@trpc/server";
import { openAsBlob } from "fs";
import { z } from "zod";
import { type PatientChart, type ReportSet } from "~/core";
import { env } from "~/env";
import { differenceWith, groupBy, isEqual, orderBy, shuffle } from "lodash";
import { getPatientById } from "~/server/database/getPatientDB";
import { getReportSets } from "~/server/database/reportsDB";
import { copyPatient } from "~/server/database/student/patientDB/addPatientDB";
import { getRecordingFile, readRecordingChunk } from "~/server/recordings";

// Experimental: Gemini listens to every recording and charts on a copy of the patient's template, once with each model,
// and an admin compares the results. The copies belong to no student, so students never see them.

// Reviewers only get to see "Model A" and "Model B", so that they judge the chart and not the model
const models = ["gemini-helium", "gemini-3.8-flash"]

/** A recording that never finished, because the browser was closed, is charted once nothing was added to it for this long */
const ABANDONED_AFTER_MS = 15 * 60_000
/** Longer than a draft can take with all of its retries, so the server must have restarted while working on it */
const INTERRUPTED_AFTER_MS = 45 * 60_000
const GEMINI_TIMEOUT_MS = 5 * 60_000

/** Most text in a chart is limited to this by the database */
const shortText = z.string().transform(text => text.slice(0, 191))
/** Notes are shown as HTML, and would run any code that is in there */
const richText = z.string().transform(text => text.replaceAll("<", "&lt;").replaceAll("\n", "<br>"))

/** The parts of a PatientChart that Gemini fills in */
const answerSchema = z.object({
    chiefComplaint: shortText,
    allergies: z.array(z.object({ name: shortText, reaction: shortText })),
    medicalHistory: z.array(z.object({ date: shortText, title: shortText, notes: richText.pipe(shortText) })),
    socialHistory: z.array(shortText),
    note: richText,
    studentReports: z.array(z.object({ setName: shortText, fieldName: shortText, value: shortText, time: shortText }))
})

/** Call this when a recording starts */
export async function createChartDrafts(db: PrismaClient, file: string, templateId: number | null, recordedAt: Date) {
    // The drafts are named by their order. Mixing them makes Model A a different model from one recording to the next
    await db.chart_Draft.createMany({ data: shuffle(models).map(model => ({ file, model, template_id: templateId, recorded_at: recordedAt, status: "recording" })) })
}

/** Charts the recordings that were not charted yet. Runs in the background, errors are saved with the draft */
export function startPendingDrafts(db: PrismaClient) {
    if (!env.GEMINI_API_KEY) return
    const gemini = new GoogleGenAI({
        apiKey: env.GEMINI_API_KEY,
        httpOptions: { timeout: GEMINI_TIMEOUT_MS, retryOptions: { attempts: 3, initialDelay: 5 } }
    })

    void (async () => {
        const pending = await db.chart_Draft.findMany({ where: { status: { in: ["recording", "waiting"] } }, orderBy: { id: "asc" } })
        for (const drafts of Object.values(groupBy(pending, "file"))) {
            const { file, status } = drafts[0]!
            if (status === "waiting" || await isAbandoned(file)) await draftCharts(db, gemini, drafts)
        }
    })().catch(e => console.error("Could not chart the recordings:", e))
}

/** The browser calls this when all of the audio is saved */
export async function finishRecording(db: PrismaClient, file: string) {
    // After a long connection problem, the first part may have been charted already as if it was the whole recording.
    // In that case audio was added after the draft was written, and it has to be written again
    const { modifiedAt } = await getRecordingFile(file)
    const isUnfinished = { file, OR: [{ status: "recording" }, { updated_at: { lt: modifiedAt } }] }
    await db.patient.updateMany({ where: { chart_draft: { some: isUnfinished } }, data: { deleted: true } })
    await db.chart_Draft.updateMany({ where: isUnfinished, data: { status: "waiting", patient_id: null, error: null, votes: 0 } })
    startPendingDrafts(db)
}

/** A recording is identified by the id of its first draft */
export async function getEncounterRecordings(db: PrismaClient) {
    requireExperiment()
    startPendingDrafts(db)
    const drafts = await db.chart_Draft.findMany({ orderBy: { id: "asc" } })
    const recordings = Object.values(groupBy(drafts, "file")).map(drafts => ({
        id: drafts[0]!.id,
        patientName: getPatientName(drafts[0]!),
        recordedAt: drafts[0]!.recorded_at,
        drafts: drafts.map((d, i) => ({ name: getDraftName(i), status: getStatus(d), votes: d.votes }))
    }))
    return { isGeminiReady: !!env.GEMINI_API_KEY, recordings: orderBy(recordings, "recordedAt", "desc") }
}

export async function getEncounterRecording(db: PrismaClient, id: number) {
    requireExperiment()
    const first = await getDraft(db, id)
    const drafts = await db.chart_Draft.findMany({ where: { file: first.file }, orderBy: { id: "asc" } })
    const template = first.template_id === null ? null : await getPatientById(db, first.template_id)
    return {
        patientName: getPatientName(first),
        recordedAt: first.recorded_at,
        drafts: await Promise.all(drafts.map(async (d, i) => ({
            id: d.id, name: getDraftName(i), status: getStatus(d), votes: d.votes, patientId: d.patient_id,
            error: d.error?.replaceAll(d.model, getDraftName(i)),
            additions: d.patient_id === null ? null : getAdditions(await getPatientById(db, d.patient_id), template)
        })))
    }
}

export async function getRecordingAudio(db: PrismaClient, id: number, offset: number) {
    requireExperiment()
    return await readRecordingChunk((await getDraft(db, id)).file, offset)
}

/** Only for drafts that failed, or that were interrupted by a server restart */
export async function retryChartDraft(db: PrismaClient, draftId: number) {
    requireExperiment()
    const interruptedBefore = new Date(Date.now() - INTERRUPTED_AFTER_MS)
    await db.chart_Draft.updateMany({
        where: { id: draftId, OR: [{ status: "failed" }, { status: "processing", updated_at: { lt: interruptedBefore } }] },
        data: { status: "waiting", error: null }
    })
    startPendingDrafts(db)
}

export async function voteForChartDraft(db: PrismaClient, draftId: number) {
    requireExperiment()
    const { count } = await db.chart_Draft.updateMany({ where: { id: draftId, status: "done" }, data: { votes: { increment: 1 } } })
    if (count === 0) throw new TRPCError({ code: "NOT_FOUND", message: "Chart not found" })
}

async function getDraft(db: PrismaClient, id: number) {
    const draft = await db.chart_Draft.findUnique({ where: { id } })
    if (!draft) throw new TRPCError({ code: "NOT_FOUND", message: "Recording not found" })
    return draft
}

function requireExperiment() {
    if (env.NEXT_PUBLIC_EXPERIMENTAL_RECORDING !== "true") throw new TRPCError({ code: "NOT_FOUND" })
}

/** All drafts have to be of the same recording */
async function draftCharts(db: PrismaClient, gemini: GoogleGenAI, pending: Chart_Draft[]) {
    const drafts: Chart_Draft[] = []
    for (const draft of pending) {
        // Another request may have started on it in the meantime
        const { count } = await db.chart_Draft.updateMany({ where: { id: draft.id, status: draft.status }, data: { status: "processing" } })
        if (count > 0) drafts.push(draft)
    }
    if (!drafts[0]) return
    const { file, template_id, recorded_at } = drafts[0]

    const fail = async (id: number, e: unknown) => {
        console.error(`Chart draft ${id} failed:`, e)
        await db.chart_Draft.updateMany({ where: { id }, data: { status: "failed", error: e instanceof Error ? e.message : String(e) } })
    }

    let uploaded: GeminiFile | undefined
    try {
        const template = template_id === null ? null : await getPatientById(db, template_id)
        if (!template) throw new Error("There is no chart to write on, because no patient was opened during the recording or the patient was deleted")

        uploaded = await uploadRecording(gemini, file)
        const audio = createPartFromUri(uploaded.uri!, uploaded.mimeType!)
        const reportSets = await getReportSets(db)

        await Promise.all(drafts.map(async ({ id, model }) => {
            try {
                const response = await gemini.models.generateContent({
                    model,
                    contents: [audio, makePrompt(template, reportSets)],
                    config: {
                        responseMimeType: "application/json",
                        responseJsonSchema: makeJsonSchema(reportSets),
                        // The models have different defaults, using the same level keeps the comparison fair
                        thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM }
                    }
                })
                const reason = response.candidates?.[0]?.finishReason ?? response.promptFeedback?.blockReason ?? "no answer"
                if (String(reason) !== "STOP") throw new Error(`Gemini did not finish the chart (${reason})`)

                const { dbId } = await copyPatient(db, chartOn(template, response.text ?? "", reportSets, recorded_at))
                await db.chart_Draft.updateMany({ where: { id }, data: { status: "done", patient_id: dbId } })
            } catch (e) {
                await fail(id, e)
            }
        }))
    } catch (e) {
        await Promise.all(drafts.map(({ id }) => fail(id, e)))
    } finally {
        if (uploaded?.name) await gemini.files.delete({ name: uploaded.name })
            .catch(e => console.error("Could not delete a recording from Gemini, it expires in 48 hours:", e))
    }
}

async function uploadRecording(gemini: GoogleGenAI, file: string) {
    const { filePath, mimeType, size } = await getRecordingFile(file)
    if (size === 0) throw new Error("The recording is empty")

    // As a blob, because given a path the package also sends the file's name, which has the patient's name in it
    const audio = await openAsBlob(filePath, { type: mimeType })
    let uploaded = await gemini.files.upload({ file: audio, config: { mimeType } })

    // Long recordings can take a moment before they are ready
    const giveUpAt = Date.now() + GEMINI_TIMEOUT_MS
    while (uploaded.state === FileState.PROCESSING && Date.now() < giveUpAt) {
        await new Promise(resolve => setTimeout(resolve, 2000))
        uploaded = await gemini.files.get({ name: uploaded.name! })
    }
    if (uploaded.state !== FileState.ACTIVE) throw new Error("Gemini could not read the recording")
    return uploaded
}

function getDraftName(index: number) {
    return "Model " + "AB".charAt(index)
}

/** The recordings are in a folder with the patient's name */
function getPatientName({ file }: Chart_Draft) {
    return file.split("/")[0]!
}

function getStatus({ status, updated_at }: Chart_Draft) {
    const isInterrupted = status === "processing" && Date.now() - updated_at.getTime() > INTERRUPTED_AFTER_MS
    return isInterrupted ? "failed" : status
}

async function isAbandoned(file: string) {
    const recording = await getRecordingFile(file).catch(() => null)
    // When the file is missing, trying to chart it shows the admin what is wrong
    return !recording || Date.now() - recording.modifiedAt.getTime() > ABANDONED_AFTER_MS
}

/** The template with everything from Gemini's answer added to it */
function chartOn(template: PatientChart, answer: string, reportSets: ReportSet[], recordedAt: Date): PatientChart {
    const added = answerSchema.parse(JSON.parse(answer))
    const timeZone = "America/New_York"
    const reports = added.studentReports.flatMap(report => {
        const set = reportSets.find(s => s.name === report.setName)
        return set ? [{ ...report, date: recordedAt.toLocaleDateString("en-US", { timeZone }), reportType: set.type }] : []
    })
    return {
        ...template,
        chiefComplaint: added.chiefComplaint || template.chiefComplaint,
        allergies: [...template.allergies, ...added.allergies],
        medicalHistory: [...template.medicalHistory, ...added.medicalHistory],
        socialHistory: [...template.socialHistory, ...added.socialHistory],
        notes: [...template.notes, { type: "Nursing Note", date: recordedAt.toLocaleString("en-US", { timeZone }), note: added.note }],
        studentReports: [...template.studentReports, ...reports]
    }
}

/** What the model wrote, without what was in the template already. Otherwise a reviewer can't tell them apart */
function getAdditions(chart: PatientChart | null, template: PatientChart | null) {
    if (!chart) return null
    return {
        chiefComplaint: chart.chiefComplaint === template?.chiefComplaint ? null : chart.chiefComplaint,
        allergies: differenceWith(chart.allergies, template?.allergies ?? [], isEqual),
        medicalHistory: differenceWith(chart.medicalHistory, template?.medicalHistory ?? [], isEqual),
        socialHistory: differenceWith(chart.socialHistory, template?.socialHistory ?? [], isEqual),
        notes: differenceWith(chart.notes, template?.notes ?? [], isEqual),
        studentReports: differenceWith(chart.studentReports, template?.studentReports ?? [], isEqual)
    }
}

function makePrompt({ chiefComplaint, allergies, medicalHistory, socialHistory }: PatientChart, reportSets: ReportSet[]) {
    const fields = reportSets.map(set => `${set.name}\n` + set.reportFields.map(f => {
        const labels = f.labels?.length ? ` (start the value with ${f.labels.join(" or ")})` : ""
        const options = f.options?.length ? `: ${f.options.join(" | ")}` : ""
        return `- ${f.name}${labels}${options}`
    }).join("\n")).join("\n\n")

    return `This is a recording of a nursing student with a simulated patient, in a training lab. Add this encounter to the patient's chart.

Rules:
- Only chart what was said in the recording. Never guess, and never fill in a normal finding that nobody mentioned.
- The chart already has the information below. Only add what is new or different, in the lists as well as in "chiefComplaint".
- Leave a text empty, or a list without items, when there is nothing to add.
- Except for "note", keep every text under 150 characters.
- Long silences and background noise are normal, ignore them.
- If someone corrects themselves, chart the correction.
- Do not diagnose, and do not suggest orders or treatment.

What to write:
- "chiefComplaint": why the patient is here, in a few words.
- "allergies", "medicalHistory" and "socialHistory": what the patient reported.
- "note": a short nursing note about the encounter, in plain text. Include medications that were discussed or given. If there is no conversation in the recording, only say that.
- "studentReports": the vitals and assessment findings, one item for each. "setName" and "fieldName" come from the list below. When the field has options, "value" is one of them exactly as written. "time" is when it was said, as MM:SS from the start of the recording.

Already in the chart:
${JSON.stringify({ chiefComplaint, allergies, medicalHistory, socialHistory })}

Sets with their fields and options:

${fields}`
}

function makeJsonSchema(reportSets: ReportSet[]) {
    const text = { type: "string" }
    const list = (items: object) => ({ type: "array", items })
    const object = (properties: object) => ({ type: "object", properties, required: Object.keys(properties) })
    return object({
        chiefComplaint: text,
        allergies: list(object({ name: text, reaction: text })),
        medicalHistory: list(object({ date: text, title: text, notes: text })),
        socialHistory: list(text),
        note: text,
        studentReports: list(object({ setName: { type: "string", enum: reportSets.map(s => s.name) }, fieldName: text, value: text, time: text }))
    })
}
