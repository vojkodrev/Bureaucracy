import { Copy, Save, Undo2 } from "lucide-react";
import {
    Menubar,
    MenubarContent,
    MenubarItem,
    MenubarMenu,
    MenubarShortcut,
    MenubarTrigger,
} from "@/components/ui/menubar";

type Props = {
    canSave: boolean;
    canRevert: boolean;
    canDuplicate: boolean;
    isSaving: boolean;
    isDuplicating: boolean;
    onSave: () => void;
    onRevert: () => void;
    onDuplicate: () => void;
};

export default function GoodsReceiptMenu(props: Props) {
    return (
        <Menubar className="mb-6 w-fit">
            <MenubarMenu>
                <MenubarTrigger>File</MenubarTrigger>
                <MenubarContent className="min-w-56 whitespace-nowrap">
                    <MenubarItem
                        disabled={!props.canSave || props.isSaving}
                        onClick={props.onSave}
                    >
                        <Save />
                        {props.isSaving ? "Saving…" : "Save"}
                        <MenubarShortcut>Ctrl+S</MenubarShortcut>
                    </MenubarItem>
                </MenubarContent>
            </MenubarMenu>
            <MenubarMenu>
                <MenubarTrigger>Edit</MenubarTrigger>
                <MenubarContent className="min-w-44 whitespace-nowrap">
                    <MenubarItem
                        disabled={!props.canRevert}
                        onClick={props.onRevert}
                    >
                        <Undo2 /> Revert
                    </MenubarItem>
                    <MenubarItem
                        disabled={!props.canDuplicate || props.isDuplicating}
                        onClick={props.onDuplicate}
                    >
                        <Copy />
                        {props.isDuplicating ? "Duplicating…" : "Duplicate"}
                    </MenubarItem>
                </MenubarContent>
            </MenubarMenu>
        </Menubar>
    );
}
