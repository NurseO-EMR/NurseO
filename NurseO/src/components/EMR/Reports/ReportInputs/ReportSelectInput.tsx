import { useState } from "react"
import { Input } from "~/components/common/ui/input"
import { Label } from "~/components/common/ui/label"
import { Select } from "~/components/common/ui/select"
import { type ReportField } from "~/core"

type Props = {
    className: string,
    id: string,
    disabled: boolean,
    onChange: (value: string) => void,
    field: ReportField
}

export function ReportSelectInput(props: Props) {
    const [abnormalOption, setAbnormalOption] = useState("")

    const onChangeHandler = (value: string) => {
        setAbnormalOption(value.includes("(X)") ? value : "")
        props.onChange(value)
    }

    // the explanation replaces "Abnormal (X)" as the value. Without one it stays, and the form won't save it
    const onExplanationChangeHandler = (explanation: string) => {
        props.onChange(explanation.trim() ? explanation : abnormalOption)
    }


    if (props.field.labels?.length && props.field.labels.length > 0) {
        return (
            <div className={props.className}>
                <Label htmlFor={props.id} className="text-sm font-medium">{props.field.name}</Label>
                {props.field.labels?.map(l => (
                    <div key={`${props.field.name}-${l}`}>
                        <Label htmlFor={`${props.id}-${l}`} className="text-sm font-medium" aria-label={`${props.field.name} - ${l}`}>{l}</Label>
                        <Select id={`${props.id}-${l}`} disabled={props.disabled} onChange={onChangeHandler} >
                            <>
                                <option></option>
                                {props.field.options?.map((o, i) => <option value={o} key={o + i}>{o}</option>)}
                            </>
                        </Select>
                    </div>
                ))}
            </div>
        )
    } else return (
        <div className={props.className}>
            <Label htmlFor={props.id} className="text-sm font-medium">{props.field.name}</Label>
            <Select id={props.id} disabled={props.disabled} onChange={onChangeHandler} className="mt-6">
                <>
                    <option></option>
                    {props.field.options?.map((o, i) => <option value={o} key={o + i}>{o}</option>)}
                </>
            </Select>
            {abnormalOption &&
                <div key={`${props.id}-emptyBox`} className="">
                    <Label htmlFor={`${props.id}-emptyBox`} className="text-sm font-medium">Explain</Label>
                    <Input id={`${props.id}-emptyBox`} disabled={props.disabled} aria-label={`${props.field.name} - Abnormal - Explain`} required className="border-black invalid:border-primary invalid:border-2" onChange={e => onExplanationChangeHandler(e.currentTarget.value)} />
                </div>
            }
        </div>
    )
}

