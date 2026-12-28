import { faPills } from "@fortawesome/free-solid-svg-icons";
import { useState } from "react";
import { Input } from "~/components/Admin/Form/Input";
import { SearchableSelect } from "~/components/Admin/Form/SearchableSelect";
import { BaseStage, type BaseStageProps } from "~/components/Admin/Stages/BaseStage";
import type { Medication } from "~/core/index";
import { api } from "~/utils/api";
import { LoadingCard } from "~/components/Admin/loadingCard";

export type Props = BaseStageProps & {
    onNext: (id: number, brandName: string, genericName: string) => void
};

export function MedBasicInfoStage(props: Props) {

    const { data: meds, isLoading } = api.admin.getAllMeds.useQuery()

    const [id, setId] = useState(-1)
    const [brandName, setBrandName] = useState("")
    const [genericName, setGenericName] = useState("")
    const [switchBrandToFreeText, setSwitchBrandToFreeText] = useState(false)
    const [disableBrandName, setDisableBrandName] = useState(false)


    const onNextClickHandler = () => {
        props.onNext(id, brandName, genericName)
    }


    const onMedNameChangeHandler = (id: string) => {
        const numericId = parseInt(id)
        const IDedMed = meds?.find(m => m.id === numericId)
        setId(numericId)
        if (IDedMed) {
            setBrandName(IDedMed.brandName ?? "")
            setGenericName(IDedMed.genericName ?? "")
            setSwitchBrandToFreeText(true)
        }
    }


    const onNewMedCreated = (brandName?: string, genericName?: string) => {
        console.log("hello")
        const med: Medication = {
            id: -1,
            brandName,
            genericName,
            locations: []
        }

        if (!meds) return;

        meds.push(med);
        setBrandName(brandName ?? "")
        setGenericName(genericName ?? "")
        setId(med.id)
        setSwitchBrandToFreeText(true)
        setDisableBrandName(false)
    }

    if (isLoading && !meds) return <LoadingCard />

    return <BaseStage {...props} title="Let's start with the basics, brand, generic, and barcode please!" icon={faPills} onNext={onNextClickHandler}>

        <SearchableSelect label="Generic Name" options={meds!} labelKeys={["genericName"]} valueKey="id" onChange={onMedNameChangeHandler}
            creatable onCreateOption={(name) => onNewMedCreated(undefined, name)} value={id} />
        {switchBrandToFreeText ?
            <Input label="Brand Name" disabled={disableBrandName} onChange={e => setBrandName(e.currentTarget.value)}
                value={brandName} />
            :
            <SearchableSelect label="Brand Name" options={meds!} labelKeys={["brandName"]} valueKey="id" onChange={onMedNameChangeHandler} value={id} />
        }

    </BaseStage>
}