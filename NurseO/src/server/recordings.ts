import { createHmac, timingSafeEqual } from "crypto";
import { constants } from "fs";
import { mkdir, open } from "fs/promises";
import path from "path";
import { TRPCError } from "@trpc/server";
import { env } from "~/env";

// recordings/Jordan Sample/Jordan Sample 2026-12-24 14-35-10 EST.webm
const RECORDINGS_DIR = path.join(process.cwd(), "recordings")

// An hour is about 30MB, this only stops someone from filling up the disk
const MAX_RECORDING_BYTES = 500 * 1024 * 1024

/** Formats we accept, and their file extension */
const fileExtensions = { "audio/webm;codecs=opus": "webm", "audio/mp4": "m4a" }
type RecordingMimeType = keyof typeof fileExtensions
export const recordingMimeTypes = Object.keys(fileExtensions) as [RecordingMimeType, ...RecordingMimeType[]]

/** Creates an empty file for the recording. The id it returns is needed to add audio to it.
 * patientName is null when the recording ended before a chart was opened.
 * startedMsAgo is used instead of a date because the clock on the student's computer can be wrong */
export async function createRecording(patientName: string | null, startedMsAgo: number, mimeType: RecordingMimeType) {
    if (env.NEXT_PUBLIC_EXPERIMENTAL_RECORDING !== "true") throw new TRPCError({ code: "NOT_FOUND" })

    const startedAt = new Date(Date.now() - startedMsAgo)
    const name = makeSafeFileName(patientName ?? "")
    const extension = fileExtensions[mimeType]
    const baseName = `${name} ${getEasternDateTime(startedAt)}`
    await mkdir(path.join(RECORDINGS_DIR, name), { recursive: true })

    // Two stations can start recording the same patient at the same second
    for (let copy = 1; ; copy++) {
        const file = `${name}/${baseName}${copy > 1 ? ` (${copy})` : ""}.${extension}`
        try {
            await (await open(path.join(RECORDINGS_DIR, file), "wx")).close()
            return makeId(file)
        } catch (e) {
            if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e
        }
    }
}

/** Safe to call more than once with the same chunk, the browser resends a chunk when it doesn't hear back.
 * Each chunk has a fixed position in the file, so a resend can only overwrite itself */
export async function saveRecordingChunk(id: string, offset: number, chunk: Buffer) {
    const filePath = getPathFromId(id)
    if (!filePath) throw new TRPCError({ code: "NOT_FOUND", message: "Recording not found" })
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

// Students can record without an account, so the id is signed. Otherwise anyone who can guess
// a patient's name and the time could overwrite that recording, or other files on the server
function makeId(file: string) {
    return `${Buffer.from(file).toString("base64url")}.${sign(file)}`
}

function getPathFromId(id: string) {
    const [encodedFile = "", signature = ""] = id.split(".")
    const file = Buffer.from(encodedFile, "base64url").toString()
    const expected = Buffer.from(sign(file))
    const actual = Buffer.from(signature)
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null
    return path.join(RECORDINGS_DIR, file)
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
