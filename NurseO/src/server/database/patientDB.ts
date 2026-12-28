import type { PatientChart } from "~/core/index";
import { type PrismaClient } from "@prisma/client";
import type { Response } from "~/types/protocolTypes";

export async function getPatientList(db: PrismaClient) {
    const patients = await db.$queryRaw<{ id: number, name: string, dob: string, barcode: string, courseName: string, courseId: number }[]>`
        SELECT Patient.id, Patient.name, dob, patient_bar_code as barcode, Course.name as courseName, Course.id as courseId
        FROM Patient 
        LEFT JOIN Course ON Course.id = Patient.course_id
        WHERE template = true
        AND deleted = false;
    `
    return patients
}

export async function deletePatient(db: PrismaClient, patientId: number): Response<boolean> {
    try {
        await db.patient.update({
            data: {
                deleted: true
            }, where: {
                id: patientId
            }
        })
        return { err: null, data: true }
    } catch (e) {
        return { err: String(e), data: null }
    }
}

export async function addPatientWMetaDataOnly(db: PrismaClient, patient: PatientChart) {
    const data = await db.patient.create({
        data: {
            name: patient.name,
            dob: patient.dob,
            gender: patient.gender,
            height: patient.height,
            weight: patient.weight,
            diagnosis: patient.diagnosis,
            age: patient.age,
            patient_bar_code: patient.id,
            template: true,
            time_hour: patient.time.hour,
            time_minute: patient.time.minute,
            lab_doc_url: patient.labDocURL,
            imaging_url: patient.imagingURL,
            course_id: patient.courseId,
            chief_complaint: patient.chiefComplaint,
            code: patient.code
        }
    })

    return data.id
}
