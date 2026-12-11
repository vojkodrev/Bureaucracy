import { Copy, Save, Trash2, Undo2 } from 'lucide-react'
import { Menubar, MenubarContent, MenubarItem, MenubarMenu, MenubarSeparator, MenubarShortcut, MenubarTrigger } from '@/components/ui/menubar'

type CustomerMenuProps = {
    canSave: boolean
    canRevert: boolean
    canDuplicate: boolean
    canDelete: boolean
    isSaving: boolean
    isDuplicating: boolean
    onSave: () => void
    onRevert: () => void
    onDuplicate: () => void
    onDelete: () => void
}

function CustomerMenu({
    canSave, canRevert, canDuplicate, canDelete, isSaving, isDuplicating,
    onSave, onRevert, onDuplicate, onDelete,
}: CustomerMenuProps) {
    return (
        <Menubar className="mb-6 w-fit">
            <MenubarMenu>
                <MenubarTrigger>File</MenubarTrigger>
                <MenubarContent className="min-w-56 whitespace-nowrap">
                    <MenubarItem disabled={!canSave || isSaving} onClick={onSave}>
                        <Save />{isSaving ? 'Saving…' : 'Save'}
                        <MenubarShortcut>Ctrl+S</MenubarShortcut>
                    </MenubarItem>
                </MenubarContent>
            </MenubarMenu>
            <MenubarMenu>
                <MenubarTrigger>Edit</MenubarTrigger>
                <MenubarContent className="min-w-44 whitespace-nowrap">
                    <MenubarItem disabled={!canRevert || isSaving} onClick={onRevert}>
                        <Undo2 />Revert
                    </MenubarItem>
                    <MenubarItem disabled={!canDuplicate || isDuplicating} onClick={onDuplicate}>
                        <Copy />{isDuplicating ? 'Duplicating…' : 'Duplicate'}
                    </MenubarItem>
                    <MenubarSeparator />
                    <MenubarItem variant="destructive" disabled={!canDelete} onClick={onDelete}>
                        <Trash2 />Delete
                    </MenubarItem>
                </MenubarContent>
            </MenubarMenu>
        </Menubar>
    )
}

export default CustomerMenu
