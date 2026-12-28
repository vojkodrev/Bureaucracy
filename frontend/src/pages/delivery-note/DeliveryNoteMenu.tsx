import { CalendarArrowUp, Copy, Mail, PackageCheck, Printer, Receipt, Save, Trash2, Undo2 } from 'lucide-react'
import {
    Menubar,
    MenubarContent,
    MenubarItem,
    MenubarMenu,
    MenubarSeparator,
    MenubarShortcut,
    MenubarTrigger,
} from '@/components/ui/menubar'

type Props = {
    canSave: boolean
    canPrint: boolean
    canEmail: boolean
    canRevert: boolean
    canDuplicate: boolean
    canDelete: boolean
    canMove: boolean
    isSaving: boolean
    isDuplicating: boolean
    onSave: () => void
    onPrint: () => void
    onEmail: () => void
    onRevert: () => void
    onDuplicate: () => void
    onDelete: () => void
    onMove: () => void
    onConvertToInvoice: () => void
    onConvertToGoodsReceipt: () => void
}

export default function DeliveryNoteMenu(props: Props) {
    return (
        <Menubar className="w-fit">
            <MenubarMenu>
                <MenubarTrigger>File</MenubarTrigger>
                <MenubarContent className="min-w-56 whitespace-nowrap">
                    <MenubarItem
                        disabled={!props.canSave || props.isSaving}
                        onClick={props.onSave}
                    >
                        <Save />
                        {props.isSaving ? 'Saving…' : 'Save'}
                        <MenubarShortcut>Ctrl+S</MenubarShortcut>
                    </MenubarItem>
                    <MenubarSeparator />
                    <MenubarItem
                        disabled={!props.canPrint}
                        onClick={props.onPrint}
                    >
                        <Printer />
                        Print
                        <MenubarShortcut>Ctrl+P</MenubarShortcut>
                    </MenubarItem>
                    <MenubarItem disabled={!props.canEmail} onClick={props.onEmail}>
                        <Mail />Send email
                    </MenubarItem>
                </MenubarContent>
            </MenubarMenu>
            <MenubarMenu>
                <MenubarTrigger>Edit</MenubarTrigger>
                <MenubarContent className="w-max min-w-60 whitespace-nowrap">
                    <MenubarItem
                        disabled={!props.canRevert}
                        onClick={props.onRevert}
                    >
                        <Undo2 />
                        Revert
                    </MenubarItem>
                    <MenubarItem
                        disabled={
                            !props.canDuplicate || props.isDuplicating
                        }
                        onClick={props.onDuplicate}
                    >
                        <Copy />
                        {props.isDuplicating ? 'Duplicating…' : 'Duplicate'}
                    </MenubarItem>
                    <MenubarItem disabled={!props.canMove} onClick={props.onMove}>
                        <CalendarArrowUp />Move to business year
                    </MenubarItem>
                    <MenubarSeparator />
                    <MenubarItem variant="destructive" disabled={!props.canDelete} onClick={props.onDelete}>
                        <Trash2 />Delete
                    </MenubarItem>
                </MenubarContent>
            </MenubarMenu>
            <MenubarMenu>
                <MenubarTrigger>Convert</MenubarTrigger>
                <MenubarContent className="min-w-44 whitespace-nowrap">
                    <MenubarItem onClick={props.onConvertToInvoice}>
                        <Receipt />Invoice
                    </MenubarItem>
                    <MenubarItem onClick={props.onConvertToGoodsReceipt}>
                        <PackageCheck />Goods receipt
                    </MenubarItem>
                </MenubarContent>
            </MenubarMenu>
        </Menubar>
    )
}
