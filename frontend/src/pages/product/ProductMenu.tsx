import { Copy, PackagePlus, Save, Undo2 } from 'lucide-react'
import {
    Menubar,
    MenubarContent,
    MenubarItem,
    MenubarMenu,
    MenubarShortcut,
    MenubarTrigger,
} from '@/components/ui/menubar'

type ProductMenuProps = {
    canSave: boolean
    canRevert: boolean
    canDuplicate: boolean
    isSaving: boolean
    isDuplicating: boolean
    onSave: () => void
    onRevert: () => void
    onDuplicate: () => void
    canCreateInventoryItem?: boolean
    onCreateInventoryItem?: () => void
    readOnly?: boolean
}

function ProductMenu({
    canSave,
    canRevert,
    canDuplicate,
    isSaving,
    isDuplicating,
    onSave,
    onRevert,
    onDuplicate,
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
