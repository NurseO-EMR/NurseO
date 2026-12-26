import PageView from "../_PageView";
import { useRef, useState } from "react";
import { createEmptyPatient } from "~/services/Util";
import { cloneDeep, isEqual } from "lodash";
import { Announcement, broadcastAnnouncement } from "~/services/AnnouncementService";
import { PatientProcess } from "~/stages/CreatePatient/PatientProcess";
import type { PatientChart } from "~/core/index";
import { api } from "~/utils/api";


export default function CreatePatientPage() {

    const updateTemplatePatientMutation = api.admin.updatePatient.useMutation()
    const addPatientWMetaDataOnlyMutation = api.admin.addPatientWMetaDataOnly.useMutation()
    const [currentStage, setCurrentStage] = useState(0)
    const [patient, setPatient] = useState(createEmptyPatient());
    const [oldPatient, setOldPatient] = useState(createEmptyPatient());
    const creating = useRef(false)
    const isCreated = oldPatient.dbId !== -1


    const onNextClickHandler = async (newPatient: PatientChart) => {
        const stage = currentStage + 1;

        if (!isCreated) {
            // the barcode is entered in the second stage, so nothing is saved before that
            if (currentStage === 0) {
                setPatient(newPatient)
                setCurrentStage(stage)
                return
            }

            // stops a double click from creating the patient twice
            if (creating.current) return
            creating.current = true
            try {
                newPatient.dbId = await addPatientWMetaDataOnlyMutation.mutateAsync({ patient: newPatient })
            } catch (e) {
                broadcastAnnouncement("Error while adding patient " + String(e), Announcement.error)
                return
            } finally {
                creating.current = false
            }

            broadcastAnnouncement("patient added", Announcement.success)
            setPatient(newPatient)
            setOldPatient(cloneDeep(newPatient))
            setCurrentStage(stage)
            return
        }

        setCurrentStage(stage);
        if (!isEqual(oldPatient, newPatient)) {
            // once it's created move to updating it
            console.log("updating...")
            newPatient.dbId = oldPatient.dbId
            await updateTemplatePatientMutation.mutateAsync({ oldPatient, newPatient }).catch((e) => broadcastAnnouncement("Error while updating patient " + e, Announcement.error))
            broadcastAnnouncement("patient updated", Announcement.success)
        }

        setPatient(newPatient)
        setOldPatient(cloneDeep(newPatient))

    }
    const onPrevClickHandler = () => {
        let stage = currentStage - 1;
        if (stage < 0) stage = 0;
        setCurrentStage(stage);
    }

    const onAddPatientClickHandler = async () => {
        await onNextClickHandler(patient);
    }

    const stageSkipFn = (stage: number) => {
        if (!isCreated) broadcastAnnouncement("first two stages are required, please use the next button to processed", Announcement.error)
        else setCurrentStage(stage)
    }

    return (
        <PageView>
            <PatientProcess
                currentStage={currentStage}
                initialPatient={patient}
                onNext={onNextClickHandler}
                onPrev={onPrevClickHandler}
                onFinialStage={onAddPatientClickHandler}
                skipStage={stageSkipFn}
            />
        </PageView>
    );
}