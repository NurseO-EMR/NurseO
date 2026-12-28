import { groupBy, uniq } from "lodash";
import { ReportType, type StudentReport, type ReportField } from "~/core/index";
import { useEffect, useState } from "react";
import { Button } from "../Form/Button";
import { Input } from "../Form/Input";
import { SearchableSelect } from "../Form/SearchableSelect";
import { Td } from "../Table/Td";
import { Tr } from "../Table/Tr";

// many of the ! around arrays are justified as they are just array manipulation but typescript is not happy about them.

type Props = {
    type: ReportType,
    options: ReportField[],
    onSave: (report:StudentReport[]) => void
    setName: string,
    studentReports: StudentReport[] | undefined
}

export function ReportDynamicTable(props: Props) {
    
    const [table, setTable] = useState<string[][]>([])
    const [options, setOptions] = useState<{ name: string }[]>(getOptions(props.options, props.studentReports))

    useEffect(()=>{
        const initialTable = getInitialTable(props.studentReports?.filter(r=> r.setName === props.setName && r.reportType === props.type))
        updateTable(initialTable)

        setOptions([...getOptions(props.options, props.studentReports)])
        setTable([...initialTable])
    }, [props.options, props.setName, props.studentReports, props.type])

    const onKeyChangeHandler = (row:number, value:string)=>{
        table[row]![0] = value
        updateTable(table)
    }

    const onKeyCreateHandler = (row:number, value:string)=>{
        const key = {name:value}
        options.push(key)
        table[row]![0] = value

        setOptions([...options])
        updateTable(table)
    }

    const onTimeupdateHandler=(column:number, value:string) => {
        table[0]![column] = value
        updateTable(table)
    }

    const onValueChangeHandler = (row:number, column:number, value:string) =>{
        table[row]![column] = value
        updateTable(table)
    }

    const updateTable = (table:string[][])=>{
        // if last row has a key add an empty row
        if(table[table.length-1]![0]!.length > 0) table.push(new Array<string>(table[0]!.length).fill("",0,table[0]!.length))
        

        // if the last column is filled add another column
        if(table[0]![table[0]!.length-1]!.length > 0) {
            // eslint-disable-next-line @typescript-eslint/prefer-for-of
            for(let rowIndex = 0; rowIndex<table.length; rowIndex++) {
                table[rowIndex]!.push("")
            }
        }

        // if a row is empty remove it
        for(let rowIndex = 1; rowIndex<table.length-1; rowIndex++) {
            if(table[rowIndex]![0] === "") {
                table.splice(rowIndex, 1)
            }
        }

        // console.table(table)
        setTable([...table])
    }


    const onSaveClickHandler = ()=>{
        const times = table[0]
        const reports:StudentReport[] = []

        // -1 to remove the last row as that is the new one
        // start from 1 as 0 is the times
        for(let row = 1; row<table.length-1; row++) {
            const key = table[row]![0]

            // -1 to remove the last column as that is the last one
            //start from one as 0 is the keys 
            for(let column = 1; column<table[row]!.length-1; column++) {

                const report:StudentReport = {
                    date: "",
                    reportType: props.type,
                    setName: props.setName,
                    time: times![column]!,
                    value: table[row]![column]!,
                    fieldName: key!
                }
                reports.push(report)
            }

        }

        props.onSave(reports)
        
    }

    return <div className="my-2 max-w-[56vw]">
        <table className="w-full relative">
            <tbody>
                {table.map((row,rowIndex)=><Tr key={rowIndex}>
                    {row.map((cell,columnIndex)=>{
                        // top left corner should have nothing 
                        if(rowIndex+columnIndex === 0) return <Td key={columnIndex}><Input hideLabel 
                        label={"Empty"} value={`Time/${reportTypeToWords(props.type)}`} readOnly disabled/></Td>
                        //keys
                        else if (columnIndex === 0) return <Td key={columnIndex}><SearchableSelect hideLabel
                                                                 label={""} options={options} value={cell}
                                                                 labelKeys={["name"]} valueKey={"name"} creatable
                                                                 onChange={v=>onKeyChangeHandler(rowIndex,v)}
                                                                 onCreateOption={v=>onKeyCreateHandler(rowIndex,v)}
                                                                 /></Td>

                        // time
                        if(rowIndex === 0) return <Td key={columnIndex}><Input hideLabel label="Day/Time" placeholder="Day/Time"
                            value={cell} onChange={e => onTimeupdateHandler(columnIndex, e.currentTarget.value)} optional /></Td>
                        // values
                        else return <Td key={columnIndex}><Input hideLabel label={"value"} value={cell}
                            disabled={table[0]?.[columnIndex]?.length === 0} optional
                            onChange={e => onValueChangeHandler(rowIndex, columnIndex, e.currentTarget.value)} /></Td>
                    })}
                </Tr>)}
            </tbody>
        </table>
        <Button className="w-full bg-blue mt-5" onClick={onSaveClickHandler}>Save</Button>
    </div>
}


function reportTypeToWords(type:ReportType) {
    switch(type) {
        case ReportType.studentAssessmentReport: return "Assessment";
        case ReportType.studentIOReport: return "Record";
        case ReportType.studentVitalsReport: return "Vital";
        case ReportType.studentLabReport: return "Lab";    
    }
}



function getInitialTable(studentReports: StudentReport[] | undefined): string[][] {
    // if no student reports return default table
    if(!studentReports || studentReports.length === 0) return [
        ["", "", ""],
        ["", "", ""],
        ["","",""]
    ]

    const output:string[][] = []
    const rows = Object.entries(groupBy(studentReports, "fieldName"))

    // get the times row
    let times:string[] = []
    for(const row of rows) {
        row[1].forEach(r=>times.push(r.time))
    }

    times = uniq(times).sort()
    times.unshift("")
    output.push(times)

    // get the reports and populate them into a table 
    // eslint-disable-next-line @typescript-eslint/prefer-for-of
    for(let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
        const rowName = rows[rowIndex]![0]
        // times are sorted, so each value has to be placed under its own time (slice skips the empty corner)
        const rowEntries = times.slice(1).map(time => rows[rowIndex]![1].find(r => r.time === time && r.value)?.value ?? "")

        const rowArray = [rowName, ...rowEntries]

        output.push(rowArray)
    }

    return output

}

function getOptions(felids: ReportField[], studentReports?: StudentReport[]): { name: string }[] {
    const outputSet = new Set<string>()
    felids.forEach(f => outputSet.add(f.name))
    studentReports?.forEach(s => outputSet.add(s.fieldName))

    const outputArray: { name: string }[] = []
    outputSet.forEach(name => outputArray.push({ name: name }))
    return outputArray
}