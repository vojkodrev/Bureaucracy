import UnsavedInvoiceAlert from './UnsavedInvoiceAlert'

type Props = {
    documentName: string
    open: boolean
    onOpenChange: (open: boolean) => void
    canSave: boolean
    onSave: () => void
}

export default function SaveBeforeConversionAlert({ documentName, open, onOpenChange, canSave, onSave }: Props) {
    return <UnsavedInvoiceAlert open={open}
        onOpenChange={onOpenChange}
        onDiscard={() => { onOpenChange(false); onSave() }}
        title="Save before converting?"
        description={`This ${documentName} has not been saved with its current values. Save it before converting.`}
        actionLabel={`Save ${documentName}`} actionVariant="default" actionDisabled={!canSave} />
}
