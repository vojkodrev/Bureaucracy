import {
    BadgeCheck,
    Copy,
    FileCode2,
    FileMinus2,
    Landmark,
    Mail,
    PackageCheck,
    Printer,
    ReceiptText,
    Save,
    Trash2,
    Undo2,
} from 'lucide-react'
import {
    Menubar,
    MenubarContent,
    MenubarItem,
    MenubarMenu,
    MenubarSeparator,
    MenubarShortcut,
    MenubarTrigger,
} from '@/components/ui/menubar'

type InvoiceMenuProps = {
    canSave: boolean
    canSaveClosingText: boolean
    canPrint: boolean
    canEmail: boolean
    canExportXml: boolean
    canRevert: boolean
    canDuplicate: boolean
    canDelete: boolean
    isSaving: boolean
    isDuplicating: boolean
    isExportingXml: boolean
    isExportingHalcom: boolean
    canTaxConfirm: boolean
    isTaxConfirming: boolean
    onSave: () => void
    onSaveClosingText: () => void
    onPrint: () => void
    onEmail: () => void
    onExportXml: () => void
    onExportHalcom: () => void
    onRevert: () => void
    onDuplicate: () => void
    onDelete: () => void
    onConvertToCreditNote: () => void
    onConvertToDeliveryNote: () => void
    onConvertToGoodsReceipt: () => void
    onConvertToPriceQuote: () => void
    onConvertToBankStatement: () => void
    onTaxConfirm: () => void
}

function InvoiceMenu(props: InvoiceMenuProps) {
    const {
        canSave, canSaveClosingText, canPrint, canEmail, canExportXml, canRevert, canDuplicate,
        isSaving, isDuplicating, isExportingXml, isExportingHalcom,
        canTaxConfirm, isTaxConfirming, onSave, onSaveClosingText, onPrint, onEmail,
        onExportXml, onExportHalcom, onRevert, onDuplicate,
        onConvertToCreditNote, onConvertToDeliveryNote, onConvertToGoodsReceipt, onTaxConfirm,
        onConvertToPriceQuote, onConvertToBankStatement, canDelete, onDelete,
    } = props
    return (
        <Menubar className="w-fit">
            <MenubarMenu>
                <MenubarTrigger>File</MenubarTrigger>
                <MenubarContent className="min-w-56 whitespace-nowrap">
                    <MenubarItem disabled={!canSave || isSaving} onClick={onSave}>
                        <Save />{isSaving ? 'Saving…' : 'Save'}
                        <MenubarShortcut>Ctrl+S</MenubarShortcut>
                    </MenubarItem>
                    <MenubarItem disabled={!canSaveClosingText || isSaving} onClick={onSaveClosingText}>
                        <Save />Save closing text only
                    </MenubarItem>
                    <MenubarSeparator />
                    <MenubarItem disabled={!canPrint} onClick={onPrint}>
                        <Printer />Print
                        <MenubarShortcut>Ctrl+P</MenubarShortcut>
                    </MenubarItem>
                    <MenubarItem disabled={!canEmail} onClick={onEmail}>
                        <Mail />Send email
                    </MenubarItem>
                </MenubarContent>
            </MenubarMenu>
            <MenubarMenu>
                <MenubarTrigger>Edit</MenubarTrigger>
                <MenubarContent className="min-w-44 whitespace-nowrap">
                    <MenubarItem disabled={!canRevert} onClick={onRevert}>
                        <Undo2 />Revert
                    </MenubarItem>
                    <MenubarItem disabled={!canDuplicate || isDuplicating} onClick={onDuplicate}>
                        <Copy />{isDuplicating ? 'Duplicating…' : 'Duplicate'}
                    </MenubarItem>
                    <MenubarItem disabled={!canTaxConfirm || isTaxConfirming} onClick={onTaxConfirm}>
                        <BadgeCheck />{isTaxConfirming ? 'Tax confirming…' : 'Tax confirmation'}
                    </MenubarItem>
                    <MenubarSeparator />
                    <MenubarItem variant="destructive" disabled={!canDelete} onClick={onDelete}>
                        <Trash2 />Delete
                    </MenubarItem>
                </MenubarContent>
            </MenubarMenu>
            <MenubarMenu>
                <MenubarTrigger>Export</MenubarTrigger>
                <MenubarContent className="min-w-56 whitespace-nowrap">
                    <MenubarItem disabled={!canExportXml || isExportingXml} onClick={onExportXml}>
                        <FileCode2 />{isExportingXml ? 'Exporting XML…' : 'XML'}
                    </MenubarItem>
                    <MenubarItem disabled={!canExportXml || isExportingHalcom} onClick={onExportHalcom}>
                        <Landmark />{isExportingHalcom ? 'Exporting Halcom package…' : 'Halcom e-banking'}
                    </MenubarItem>
                </MenubarContent>
            </MenubarMenu>
            <MenubarMenu>
                <MenubarTrigger>Convert</MenubarTrigger>
                <MenubarContent className="min-w-44 whitespace-nowrap">
                    <MenubarItem onClick={onConvertToPriceQuote}>
                        <ReceiptText />Price quote
                    </MenubarItem>
                    <MenubarItem onClick={onConvertToDeliveryNote}>
                        <PackageCheck />Delivery note
                    </MenubarItem>
                    <MenubarItem onClick={onConvertToCreditNote}>
                        <FileMinus2 />Credit note
                    </MenubarItem>
                    <MenubarItem onClick={onConvertToGoodsReceipt}>
                        <PackageCheck />Goods receipt
                    </MenubarItem>
                    <MenubarItem onClick={onConvertToBankStatement}>
                        <Landmark />Bank statement
                    </MenubarItem>
                </MenubarContent>
            </MenubarMenu>
        </Menubar>
    )
}

export default InvoiceMenu
