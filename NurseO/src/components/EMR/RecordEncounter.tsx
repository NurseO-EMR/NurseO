import { faMicrophone } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useRouter } from "next/router";
import { useContext, useEffect } from "react";
import { Button } from "~/components/common/ui/button";
import { env } from "~/env";
import { discardUnsaved, onPageChange, retrySaving, startRecording, stopRecording, useEncounterRecorder } from "~/services/EncounterRecorder";
import { GlobalContext } from "~/services/State";
import { api } from "~/utils/api";

const labels = {
    idle: "Record encounter",
    starting: "Starting the recording",
    recording: "Stop recording",
    saving: "Saving the recording",
    failed: "The recording was not saved"
}

/** A microphone in the corner of every EMR page: black when off, red while recording.
 * Experimental, set NEXT_PUBLIC_EXPERIMENTAL_RECORDING="true" in .env to turn it on */
export function RecordEncounter() {
    const { patient } = useContext(GlobalContext)
    const { pathname } = useRouter()
    const { client } = api.useUtils()
    const { status, isUploadDelayed } = useEncounterRecorder()
    const isRecording = status === "recording"

    // Tells the recorder which patient a recording belongs to, and when their chart is closed
    const isInEMR = pathname.startsWith("/nurseo_emr")
    const isChartOpen = pathname.startsWith("/nurseo_emr/StudentView") && patient.name.length > 0
    useEffect(() => onPageChange(isInEMR, isChartOpen ? { id: patient.dbId, name: patient.name } : null), [isInEMR, isChartOpen, patient.dbId, patient.name])

    const onDiscardHandler = () => {
        if (confirm("Discard the part of the recording that was not saved?")) discardUnsaved()
    }

    if (env.NEXT_PUBLIC_EXPERIMENTAL_RECORDING !== "true") return null

    return (
        <>
            {isInEMR ?
                <div className="absolute right-4 top-4 z-30 flex flex-col items-end gap-1">
                    <button
                        type="button"
                        onClick={() => void (isRecording ? stopRecording() : startRecording(client))}
                        // Keeps the focus where it was. Barcode scanners press Enter, which would stop the recording if this button had the focus
                        onMouseDown={e => e.preventDefault()}
                        disabled={status !== "idle" && !isRecording}
                        aria-label={labels[status]}
                        title={labels[status]}
                        className={`flex h-8 w-8 items-center justify-center rounded-full bg-white ${isRecording ? "text-red" : "text-black"} ${status === "idle" || isRecording ? "" : "opacity-60"}`}
                    >
                        <FontAwesomeIcon icon={faMicrophone} />
                    </button>
                    {isUploadDelayed ? <span role="status" className="rounded bg-white px-2 text-xs text-red">Connection problem, keep this page open</span> : null}
                </div> : null}

            {/* Not only in the EMR, because the student may have left before the recording failed to save */}
            {status === "failed" ?
                <div role="alert" className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-4 rounded-lg border-2 border-red bg-white px-6 py-4 text-black shadow-xl">
                    <span>The end of the recording could not be saved. Keep this page open and try again.</span>
                    <Button onClick={() => void retrySaving()}>Try Again</Button>
                    <Button variant="outline" onClick={onDiscardHandler}>Discard</Button>
                </div> : null}
        </>
    )
}
