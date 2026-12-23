import { Save, Undo2 } from "lucide-react";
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
    isSaving: boolean;
    onSave: () => void;
    onRevert: () => void;
};

function BankStatementMenu({
    canSave,
    canRevert,
    isSaving,
    onSave,
    onRevert,
}: Props) {
    return (
        <Menubar className="w-fit">
            <MenubarMenu>
                <MenubarTrigger>File</MenubarTrigger>
                <MenubarContent className="min-w-56 whitespace-nowrap">
                    <MenubarItem disabled={!canSave} onClick={onSave}>
                        <Save />
                        {isSaving ? "Saving…" : "Save"}
                        <MenubarShortcut>Ctrl+S</MenubarShortcut>
                    </MenubarItem>
                </MenubarContent>
            </MenubarMenu>
            <MenubarMenu>
                <MenubarTrigger>Edit</MenubarTrigger>
                <MenubarContent className="min-w-44 whitespace-nowrap">
                    <MenubarItem disabled={!canRevert} onClick={onRevert}>
                        <Undo2 />
                        Revert
                    </MenubarItem>
                </MenubarContent>
            </MenubarMenu>
        </Menubar>
    );
}

export default BankStatementMenu;
