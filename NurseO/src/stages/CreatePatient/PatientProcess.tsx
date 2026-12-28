import { faIdCard, faHouseChimneyUser, faFlag, faHeadSideCough, faSyringe, faBookMedical, faHeart, faPills, faStethoscope, faComputer, faFileInvoice } from "@fortawesome/free-solid-svg-icons";
import { Stages } from "~/components/Admin/Stages/Stages";
import { Step } from "~/components/Admin/Steps/Step";
import { Steps } from "~/components/Admin/Steps/Steps";
import { AllergiesStage } from "./AllergiesStage";
import { type BasicInfo, BasicInfoStage, convertDateToValue } from "./BasicInfoStage";
import { ChartingStage } from "./ChartingStage";
import { CustomOrdersStage } from "./CustomOrdersStage";
import { FlagsStage } from "./FlagsStage";
import { ImmunizationsStage } from "./ImmunizationsStage";
import { MedicalHistoryStage } from "./MedicalHistoryStage";
import { OrdersStage } from "./OrdersStage";
import { PatientFinalizeStage } from "./PatientFinalizeStage";
import { ReviewStage } from "./ReviewStage";
import { type SimSpecificInfo, SimSpecificInfoStage } from "./SimSpecificInfoStage";
import { SocialHistoryStage } from "./SocialHistoryStage";
import type { Allergy, Flag, MedicalHistory, MedicationOrder, CustomOrder, StudentReport, PatientChart, Immunization } from "~/core/index";
import { useRef, useState } from "react";

type Props = {
    onNext: (patient: PatientChart, nextStage: number) => void | Promise<void>
    skipStage: (stage: number) => void
    currentStage: number
    initialPatient: PatientChart

}

export function PatientProcess(props: Props) {


    // Starts with the saved date so it isn't erased when step 2 is opened without going through step 1
    const [dob, setDOB] = useState(convertDateToValue(props.initialPatient.dob))
    const [patient, setPatient] = useState(props.initialPatient);

    const submitRef = useRef<(() => boolean) | null>(null)
    const targetStage = useRef<number | null>(null)

    const onNextClickHandler = () => {
        return props.onNext(patient, targetStage.current ?? props.currentStage + 1)
    }

    // previous and the step icons save the stage the same way next does, then go to the given stage
    const goToStage = (stage: number) => {
        if (stage < 0 || stage === props.currentStage) return
        targetStage.current = stage
        const submitted = submitRef.current?.()
        targetStage.current = null
        if (!submitted) props.skipStage(stage)
    }

    const onPrevClickHandler = () => goToStage(props.currentStage - 1)


    const onBasicInfoHandler = (basicInfo: BasicInfo) => {
        patient.name = basicInfo.name
        patient.gender = basicInfo.gender
        patient.height = basicInfo.height
        patient.weight = basicInfo.weight
        patient.diagnosis = basicInfo.diagnosis
        patient.chiefComplaint = basicInfo.chiefComplaint
        patient.code = basicInfo.code
        setDOB(basicInfo.dob)
        setPatient({ ...patient });
        onNextClickHandler();
    }

    const onSimInfoHandler = (simInfo: SimSpecificInfo) => {
        patient.id = simInfo.id
        patient.dob = simInfo.dob
        patient.age = simInfo.age
        patient.time = simInfo.time
        patient.labDocURL = simInfo.labDocURL
        patient.courseId = simInfo.courseId
        patient.imagingURL = simInfo.imagingURL
        setPatient(patient);
        onNextClickHandler()
    }

    const onAllergiesHandler = (allergies: Allergy[]) => {
        patient.allergies = allergies;
        setPatient(patient);
        onNextClickHandler();
    }

    const onFlagsHandler = (flags: Flag[]) => {
        patient.flags = flags;
        setPatient(patient);
        onNextClickHandler();
    }

    const onMedicalHistoryHandler = (medicalHistory: MedicalHistory[]) => {
        patient.medicalHistory = medicalHistory
        setPatient(patient);
        onNextClickHandler();
    }

    const onSocialHistoryHandler = (socialHistory: string[]) => {
        patient.socialHistory = socialHistory
        setPatient(patient);
        onNextClickHandler();
    }

    const onMedicalOrdersHandler = (medicalOrders: MedicationOrder[]) => {
        patient.medicationOrders = medicalOrders;
        setPatient(patient);
        onNextClickHandler();
    }

    const onImmunizationsHandler = (immunizations: Immunization[]) => {
        patient.immunizations = immunizations;
        setPatient(patient);
        onNextClickHandler();
    }

    const onCustomOrdersHandler = (customOrders: CustomOrder[]) => {
        patient.customOrders = customOrders;
        setPatient(patient);
        onNextClickHandler();
    }

    const onReportSubmitHandler = (reports: StudentReport[]) => {
        patient.studentReports = reports;
        setPatient(patient);
        onNextClickHandler();
    }




    return <>
        <Steps activeStep={props.currentStage} stageSwitchFn={goToStage}>
            <Step icon={faIdCard} />
            <Step icon={faHouseChimneyUser} />
            <Step icon={faFlag} />
            <Step icon={faHeadSideCough} />
            <Step icon={faSyringe} />
            <Step icon={faBookMedical} />
            <Step icon={faHeart} />
            <Step icon={faPills} />
            <Step icon={faStethoscope} />
            <Step icon={faComputer} />
            <Step icon={faFileInvoice} />
        </Steps>

        <Stages stage={props.currentStage}>
            <BasicInfoStage onPrev={onPrevClickHandler} submitRef={submitRef} onNext={onBasicInfoHandler} patient={patient} />
            <SimSpecificInfoStage onPrev={onPrevClickHandler} submitRef={submitRef} onNext={onSimInfoHandler} dob={dob} patient={patient} />
            <FlagsStage onPrev={onPrevClickHandler} submitRef={submitRef} onNext={onFlagsHandler} patient={patient} />
            <AllergiesStage onPrev={onPrevClickHandler} submitRef={submitRef} onNext={onAllergiesHandler} patient={patient} />
            <ImmunizationsStage onPrev={onPrevClickHandler} submitRef={submitRef} onNext={onImmunizationsHandler} patient={patient} />
            <MedicalHistoryStage onPrev={onPrevClickHandler} submitRef={submitRef} onNext={onMedicalHistoryHandler} patient={patient} />
            <SocialHistoryStage onPrev={onPrevClickHandler} submitRef={submitRef} onNext={onSocialHistoryHandler} patient={patient} />
            <OrdersStage onPrev={onPrevClickHandler} submitRef={submitRef} onNext={onMedicalOrdersHandler} patient={patient} />
            <CustomOrdersStage onPrev={onPrevClickHandler} submitRef={submitRef} onNext={onCustomOrdersHandler} patient={patient} />
            <ChartingStage onPrev={onPrevClickHandler} submitRef={submitRef} onNext={onReportSubmitHandler} patient={patient} />
            <ReviewStage onPrev={onPrevClickHandler} submitRef={submitRef} onNext={onNextClickHandler} patient={patient} customNextText="Update Patient" />
            <PatientFinalizeStage onPrev={console.log} />
        </Stages>

    </>
}