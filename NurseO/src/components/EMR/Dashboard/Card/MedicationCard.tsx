import React from 'react';
import { type MedicationOrder } from '~/core/index';
import Card from './Card';
import MedicationEntry from './MedicationEntry';

type Props = React.HTMLAttributes<HTMLDivElement> & {
    medications: MedicationOrder[],
}

export default function MedicationCard(props: Props) {
    return (
        <Card title="Medications" className={props.className} >
            <thead className="font-bold">
                <tr>
                    <th className="border-2 p-2 border-trueGray-200">Generic</th>
                    <th className="border-2 p-2 border-trueGray-200">Brand</th>
                    <th className="border-2 p-2 border-trueGray-200">Dose</th>
                    <th className="border-2 p-2 border-trueGray-200">Route</th>
                    <th className="border-2 p-2 border-trueGray-200">Frequency</th>
                    <th className="border-2 p-2 border-trueGray-200">Routine</th>
                    <th className="border-2 p-2 border-trueGray-200">Notes</th>
                </tr>
            </thead>
            <tbody>
                {props.medications.length > 0 ?
                    props.medications.map((medication, i) => <MedicationEntry key={i} order={medication}></MedicationEntry>) :
                    <tr><td colSpan={7}><span className='text-center py-2'>No medications added</span></td></tr>
                }
            </tbody>
        </Card>

    );
}
