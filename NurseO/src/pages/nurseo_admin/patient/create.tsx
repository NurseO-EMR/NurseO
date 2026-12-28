import PageView from "../_PageView";
import { useRef, useState } from "react";
import { createEmptyPatient } from "~/services/Util";
import { cloneDeep, isEqual } from "lodash";
import { Announcement, broadcastAnnouncement } from "~/services/AnnouncementService";
import { PatientProcess } from "~/stages/CreatePatient/PatientProcess";
import type { PatientChart } from "~/core/index";
import { api } from "~/utils/api";


export default function CreatePatientPage() {

    const updateTemplatePatientMutation = api.admin.updatePatient.useMutation({ networkMode: "always" }) // fail right away when offline instead of waiting silently
    const addPatientWMetaDataOnlyMutation = api.admin.addPatientWMetaDataOnly.useMutation()
    const [currentStage, setCurrentStage] = useState(0)
    const [patient, setPatient] = useState(createEmptyPatient());
    const [oldPatient, setOldPatient] = useState(createEmptyPatient());
    const creating = useRef(false)
    const saving = useRef(false)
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

        // stops a double click from saving twice
        if (saving.current) return
        if (!isEqual(oldPatient, newPatient)) {
            // once it's created move to updating it
            console.log("updating...")
            newPatient.dbId = oldPatient.dbId
            // a copy, because the stages can change newPatient while it is being saved
            const patientToSave = cloneDeep(newPatient)
            saving.current = true
            try {
                await updateTemplatePatientMutation.mutateAsync({ oldPatient, newPatient: patientToSave })
            } catch (e) {
                // oldPatient stays the same so the next try sends the change again
                broadcastAnnouncement("Error while updating patient " + String(e), Announcement.error)
                return
            } finally {
                saving.current = false
            }
            setOldPatient(patientToSave)
            broadcastAnnouncement("patient updated", Announcement.success)
        }

        // stay where the user is if they switched stages while it was saving
        setCurrentStage(current => current === currentStage ? stage : current)
    }
    const onPrevClickHandler = () => {
        let stage = currentStage - 1;
        if (stage < 0) stage = 0;
        setCurrentStage(stage);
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
                skipStage={stageSkipFn}
            />
        </PageView>
    );
}