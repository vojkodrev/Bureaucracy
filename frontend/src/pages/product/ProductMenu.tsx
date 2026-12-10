import { Copy, PackagePlus, Save, Trash2, Undo2 } from 'lucide-react'
import {
    Menubar,
    MenubarContent,
    MenubarItem,
    MenubarMenu,
    MenubarSeparator,
    MenubarShortcut,
    MenubarTrigger,
} from '@/components/ui/menubar'

type ProductMenuProps = {
    canSave: boolean
    canRevert: boolean
    canDuplicate: boolean
    canDelete?: boolean
    isSaving: boolean
    isDuplicating: boolean
    onSave: () => void
    onRevert: () => void
    onDuplicate: () => void
    onDelete?: () => void
    canCreateInventoryItem?: boolean
    onCreateInventoryItem?: () => void
    readOnly?: boolean
}

function ProductMenu({
    canSave,
    canRevert,
    canDuplicate,
    canDelete,
    isSaving,
    isDuplicating,
    onSave,
    onRevert,
    onDuplicate,
    onDelete,
    canCreateInventoryItem = false,
    onCreateInventoryItem,
    readOnly = false,
}: ProductMenuProps) {
    return (
        <Menubar className="mb-6 w-fit">
            {!readOnly && (
                <>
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
                            {onDelete && (
                                <>
                                    <MenubarSeparator />
                                    <MenubarItem variant="destructive" disabled={!canDelete} onClick={onDelete}>
                                        <Trash2 />Delete
                                    </MenubarItem>
                                </>
                            )}
                        </MenubarContent>
                    </MenubarMenu>
                </>
            )}
            {onCreateInventoryItem && (
                <MenubarMenu>
                    <MenubarTrigger>Convert</MenubarTrigger>
                    <MenubarContent className="min-w-44 whitespace-nowrap">
                        <MenubarItem disabled={!canCreateInventoryItem} onClick={onCreateInventoryItem}>
                            <PackagePlus />Inventory item
                        </MenubarItem>
                    </MenubarContent>
                </MenubarMenu>
            )}
        </Menubar>
    )
}

export default ProductMenu
