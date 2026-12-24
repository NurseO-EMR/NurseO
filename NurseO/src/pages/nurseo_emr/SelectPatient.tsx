import { useContext, useEffect, useRef, useState } from 'react';
import { Background } from '~/components/common/Background';
import SignInButton from '~/components/EMR/Form/SignInButton';
import { GlobalContext } from '~/services/State';
import { useRouter } from 'next/navigation'
import { api } from '~/utils/api';
import { handleSessionExpired } from '~/services/SessionExpired';


export default function SelectPatient() {
    const router = useRouter()
    const { studentId, setPatient, locationId } = useContext(GlobalContext)
    const [barcode, setProvidedBarcode] = useState("")
    const [error, setError] = useState("")
    const patientMutation = api.emr.student_getPatient.useMutation()
    const inputRef = useRef<HTMLInputElement>(null)


    useEffect(() => {
        if (studentId.length === 0) {
            router.push("/nurseo_emr/")
        }
    }, [router, studentId.length])




    const onClickHandler = async (wait: () => void, keepGoing: () => void) => {
        wait();
        let patient
        try {
            patient = await patientMutation.mutateAsync({ barcode: barcode, locationId, studentId })
        } catch (e) {
            const isExpired = await handleSessionExpired(e)
            keepGoing()
            setError(isExpired ? "Your session has expired. Please go back to the Case Study page and sign in again." : "Error: Something went wrong, please try again")
            return
        }

        if (patient) {
            setPatient(patient)
            router.push("/nurseo_emr/StudentView/Dashboard")
        }
        else {
            keepGoing()
            setError("Error: Patient Not Found")
            setProvidedBarcode("")
            inputRef.current?.focus()
        }
    }
    return (
        <>
            <title>NurseO EMR | Select Patient</title>
            <div>
                <Background />
                <div className="grid justify-center h-screen w-screen content-center text-center">
                    <form className="bg-white p-28 rounded-4xl border-primary/60 border-8" onSubmit={e => e.preventDefault()}>
                        <h1 className="text-4xl font-bold">Please
                            <span className="text-primary/80"> scan </span>
                            the patient armband</h1>

                        <label htmlFor="id" className='black'>( Or type the patient number here )</label>
                        <input type="text"
                            autoFocus
                            className="my-5 border-2 rounded-full text-center p-4 border-primary w-full"
                            id="id"
                            onChange={e => setProvidedBarcode(e.currentTarget.value)}
                            ref={inputRef}
                            value={barcode}
                            aria-describedby='error'
                        /><br />
                        <SignInButton onClick={onClickHandler} />
                        <div id="error" role="alert">{error}</div>
                    </form>
                </div>
            </div>
        </>

    );
}