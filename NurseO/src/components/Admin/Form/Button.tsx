type Props = {
    children: string,
    className?:string,
    onClick?: ()=>void,
    // Pressing Enter in a form clicks its first button that isn't of type "button"
    type?: "button" | "submit"
}
export function Button(props:Props) {
    return (
        <button type={props.type} className={"font-bold text-white w-full py-4 " + props.className} onClick={props.onClick}>{props.children}</button>
    )
}