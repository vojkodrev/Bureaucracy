type Options = {
    invoiceNumber: string
    invoiceId: number | null
    hasUnsavedChanges: boolean
    isLoading: boolean
    loadError: string | null
    isSaving: boolean
    isDuplicating: boolean
}

export function useSavedInvoiceActions({
    invoiceNumber, invoiceId, hasUnsavedChanges, isLoading, loadError, isSaving, isDuplicating,
}: Options) {
    const isInvoiceReady = !isLoading && !loadError && !isSaving && !isDuplicating
    const canRequestSavedInvoiceAction = isInvoiceReady && Boolean(invoiceNumber.trim())
    const canUseSavedInvoice = canRequestSavedInvoiceAction && invoiceId != null && !hasUnsavedChanges

    return { isInvoiceReady, canRequestSavedInvoiceAction, canUseSavedInvoice }
}
