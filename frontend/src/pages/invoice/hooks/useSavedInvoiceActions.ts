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
    const canRequestSavedInvoiceAction = Boolean(invoiceNumber.trim()) &&
        !isLoading && !loadError && !isSaving && !isDuplicating
    const canUseSavedInvoice = canRequestSavedInvoiceAction && invoiceId != null && !hasUnsavedChanges

    return { canRequestSavedInvoiceAction, canUseSavedInvoice }
}
