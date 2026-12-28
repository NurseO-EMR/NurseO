import { faSquareCaretUp, faSquareCaretDown } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import type { CustomOrder } from "~/core/index";
import { useState } from "react";
import { Td } from "../../Table/Td";
import { Tr } from "../../Table/Tr";
import { RichTextViewer } from "~/components/common/RichTextViewer";


type Props = {
    order: CustomOrder,
    onDelete: () => void,
    onIndexChange: (oldIndex: number, newIndex: number) => void,
    index: number,
    onEdit: () => void,
}

export function CustomOrderPreviewerEntity(props: Props) {
    const [indexValue, setIndexValue] = useState(props.index)

    const onBlurClickHandler = () => {
        // nothing to move if the number is the same or was cleared
        if (indexValue !== props.index && !Number.isNaN(indexValue)) props.onIndexChange(props.index, indexValue)
        setIndexValue(props.index)
    }

    return <Tr>
        <Td><pre>{props.order.orderType}</pre></Td>
        <Td><pre>{props.order.time}</pre></Td>
        <Td><RichTextViewer value={props.order.order} /></Td>
        <Td><button className="bg-blue h-10 text-white font-bold px-3 min-w-20"
            onClick={props.onEdit}>Edit</button></Td>
        <Td className="px-0">
            <button className="bg-red min-w-20 h-10 text-white font-bold"
                onClick={props.onDelete}>Delete</button>
        </Td>
        <Td>
            <div className="grid text-xl items-center w-10 justify-items-center">
                <FontAwesomeIcon className="cursor-pointer"
                    onClick={() => props.onIndexChange(props.index, props.index - 1)}
                    icon={faSquareCaretUp} />

                <input type={"number"} className="w-full hideInputArrows border text-center"
                    value={indexValue + 1}
                    onChange={e => setIndexValue(Number.parseInt(e.currentTarget.value) - 1)}
                    onBlur={onBlurClickHandler}
                />

                <FontAwesomeIcon className="cursor-pointer"
                    onClick={() => props.onIndexChange(props.index, props.index + 1)}
                    icon={faSquareCaretDown}
                />
            </div>

        </Td>
    </Tr>
}