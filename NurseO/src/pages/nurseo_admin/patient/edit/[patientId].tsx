import { cloneDeep, isEqual } from "lodash";
import { type PatientChart } from "~/core/index";
import { useEffect, useRef, useState } from "react";
import PageView from "../../_PageView";
import { PatientProcess } from "~/stages/CreatePatient/PatientProcess";
import { useParams } from "next/navigation";
import { api } from "~/utils/api";
import { Announcement, broadcastAnnouncement } from "~/services/AnnouncementService";
import { LoadingCard } from "~/components/Admin/loadingCard";



export default function EditPatientPage() {
    const params = useParams()
    const patientId = parseInt(params?.patientId as string)
    const { data: patient, isSuccess, isFetchedAfterMount } = api.admin.getPatientChartById.useQuery({ patientId })
    const [oldPatient, setOldPatient] = useState<PatientChart>()
    const [newPatient, setNewPatient] = useState(cloneDeep(oldPatient))
    const [currentStage, setCurrentStage] = useState(0)
    const updatePatientMutation = api.admin.updatePatient.useMutation({ networkMode: "always" }) // fail right away when offline instead of waiting silently
    const saving = useRef(false)

    useEffect(() => {
        // the cached patient can be older than the last edit, so wait for the one from the database
        if (patient && isSuccess && isFetchedAfterMount) { setOldPatient(patient) }
    }, [patient, isSuccess, isFetchedAfterMount])

    useEffect(() => {
        setNewPatient(cloneDeep(oldPatient))
    }, [oldPatient])

    const onNextClickHandler = async (newPatient: PatientChart) => {
        // stops a double click from saving twice
        if (saving.current) return
        if (oldPatient && !isEqual(oldPatient, newPatient)) {
            console.log("updating...")
            // a copy, because the stages can change newPatient while it is being saved
            const patientToSave = cloneDeep(newPatient)
            saving.current = true
            try {
                await updatePatientMutation.mutateAsync({ oldPatient, newPatient: patientToSave })
            } catch (e) {
                // oldPatient stays the same so the next try sends the change again
                broadcastAnnouncement("Error while updating: " + String(e), Announcement.error)
                return
            } finally {
                saving.current = false
            }
            setOldPatient(patientToSave)
            broadcastAnnouncement("Patient Updated", Announcement.success)
        } else { console.log("no update") }

        // stay where the user is if they switched stages while it was saving
        setCurrentStage(stage => stage === currentStage ? currentStage + 1 : stage)
    }

    const onPrevClickHandler = () => {
        let stage = currentStage - 1;
        if (stage < 0) stage = 0;
        setCurrentStage(stage);
    }

    if (!newPatient) return <LoadingCard />

    return <PageView>
        <PatientProcess currentStage={currentStage} initialPatient={newPatient}
            onNext={onNextClickHandler}
            onPrev={onPrevClickHandler}
            skipStage={setCurrentStage}
        />

    </PageView>

}