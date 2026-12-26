import { createHmac, timingSafeEqual } from "crypto";
import { constants } from "fs";
import { mkdir, open, stat } from "fs/promises";
import path from "path";
import { type PrismaClient } from "@prisma/client";
import { TRPCError } from "@trpc/server";
import { env } from "~/env";
import { createChartDrafts } from "~/server/chartDrafts";

// recordings/Jordan Sample/Jordan Sample 2026-12-24 14-35-10 EST.webm
const RECORDINGS_DIR = path.join(process.cwd(), "recordings")

// An hour is about 30MB, this only stops someone from filling up the disk
const MAX_RECORDING_BYTES = 500 * 1024 * 1024

/** Next.js warns about responses over 4MB, and base64 makes this a third larger */
const READ_CHUNK_BYTES = 2 * 1024 * 1024

/** Formats we accept, and their file extension */
const fileExtensions = { "audio/webm;codecs=opus": "webm", "audio/mp4": "m4a" }
type RecordingMimeType = keyof typeof fileExtensions
export const recordingMimeTypes = Object.keys(fileExtensions) as [RecordingMimeType, ...RecordingMimeType[]]

/** Creates an empty file for the recording. The id it returns is needed to add audio to it.
 * patientName and patientId are null when the recording ended before a chart was opened.
 * startedMsAgo is used instead of a date because the clock on the student's computer can be wrong */
export async function createRecording(db: PrismaClient, patientName: string | null, patientId: number | null, startedMsAgo: number, mimeType: RecordingMimeType) {
    if (env.NEXT_PUBLIC_EXPERIMENTAL_RECORDING !== "true") throw new TRPCError({ code: "NOT_FOUND" })

    const startedAt = new Date(Date.now() - startedMsAgo)
    const templateId = patientId === null ? null : await getTemplateId(db, patientId)
    const name = makeSafeFileName(patientName ?? "")
    const extension = fileExtensions[mimeType]
    const baseName = `${name} ${getEasternDateTime(startedAt)}`
    await mkdir(path.join(RECORDINGS_DIR, name), { recursive: true })

    // Two stations can start recording the same patient at the same second
    for (let copy = 1; ; copy++) {
        const file = `${name}/${baseName}${copy > 1 ? ` (${copy})` : ""}.${extension}`
        try {
            await (await open(path.join(RECORDINGS_DIR, file), "wx")).close()
            await createChartDrafts(db, file, templateId ?? null, startedAt)
            return makeId(file)
        } catch (e) {
            if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e
        }
    }
}

/** Students who sign in have their own copy of the template, with the same barcode */
async function getTemplateId(db: PrismaClient, patientId: number) {
    const patient = await db.patient.findUnique({ where: { id: patientId } })
    if (!patient || patient.template) return patient?.id
    const template = await db.patient.findFirst({ where: { template: true, deleted: false, patient_bar_code: patient.patient_bar_code, course_id: patient.course_id } })
    return template?.id
}

/** Safe to call more than once with the same chunk, the browser resends a chunk when it doesn't hear back.
 * Each chunk has a fixed position in the file, so a resend can only overwrite itself */
export async function saveRecordingChunk(id: string, offset: number, chunk: Buffer) {
    const filePath = path.join(RECORDINGS_DIR, getFileFromId(id))
    if (offset + chunk.length > MAX_RECORDING_BYTES) throw new TRPCError({ code: "PAYLOAD_TOO_LARGE", message: "The recording is too long" })

    const file = await open(filePath, constants.O_RDWR).catch(() => null)
    if (!file) throw new TRPCError({ code: "NOT_FOUND", message: "Recording not found" })
    try {
        if (offset > (await file.stat()).size) throw new TRPCError({ code: "CONFLICT", message: "Part of the recording is missing" })
        let written = 0
        while (written < chunk.length) {
            written += (await file.write(chunk, written, chunk.length - written, offset + written)).bytesWritten
        }
    } finally {
        await file.close()
    }
}

/** file is the path inside the recordings folder, the way it is saved in the database */
export async function getRecordingFile(file: string) {
    const filePath = path.join(RECORDINGS_DIR, file)
    const stats = await stat(filePath).catch(() => null)
    if (!stats) throw new TRPCError({ code: "NOT_FOUND", message: "The recording is no longer in the recordings folder" })
    return { filePath, mimeType: file.endsWith(".webm") ? "audio/webm" : "audio/m4a", size: stats.size, modifiedAt: stats.mtime }
}

/** One piece of a recording, for the admin to listen to */
export async function readRecordingChunk(file: string, offset: number) {
    const { filePath, mimeType, size } = await getRecordingFile(file)
    const handle = await open(filePath, "r")
    try {
        const { buffer, bytesRead } = await handle.read(Buffer.alloc(READ_CHUNK_BYTES), 0, READ_CHUNK_BYTES, offset)
        return { audioBase64: buffer.toString("base64", 0, bytesRead), nextOffset: offset + bytesRead, size, mimeType }
    } finally {
        await handle.close()
    }
}

// Students can record without an account, so the id is signed. Otherwise anyone who can guess
// a patient's name and the time could overwrite that recording, or other files on the server
function makeId(file: string) {
    return `${Buffer.from(file).toString("base64url")}.${sign(file)}`
}

export function getFileFromId(id: string) {
    const [encodedFile = "", signature = ""] = id.split(".")
    const file = Buffer.from(encodedFile, "base64url").toString()
    const expected = Buffer.from(sign(file))
    const actual = Buffer.from(signature)
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) throw new TRPCError({ code: "NOT_FOUND", message: "Recording not found" })
    return file
}

function sign(file: string) {
    // Only optional in development
    return createHmac("sha256", env.NEXTAUTH_SECRET ?? "development").update(`recording:${file}`).digest("base64url")
}

/** Removes what Windows and Linux don't allow in a file name */
function makeSafeFileName(name: string) {
    const safeName = name.replace(/[<>:"/\\|?*\x00-\x1f]/g, "-").slice(0, 80).replace(/^[\s.]+|[\s.]+$/g, "")
    return safeName || "Unknown Patient"
}

/** "2026-12-24 14-35-10 EST", or EDT in the summer. File names can't have colons on Windows */
function getEasternDateTime(date: Date) {
    const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: "America/New_York", hourCycle: "h23", timeZoneName: "short",
        year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit"
    }).formatToParts(date)
    const get = (type: Intl.DateTimeFormatPartTypes) => parts.find(p => p.type === type)?.value
    return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}-${get("minute")}-${get("second")} ${get("timeZoneName")}`
}
