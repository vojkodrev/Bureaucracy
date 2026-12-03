import { useState } from 'react'

export function useInvoiceConversionGuard(isInvoiceReady: boolean, canUseSavedInvoice: boolean) {
    const [confirmingUnsavedConversion, setConfirmingUnsavedConversion] = useState(false)

    const requestConversion = (convert: () => void) => {
        if (!isInvoiceReady) return
        if (canUseSavedInvoice) convert()
        else setConfirmingUnsavedConversion(true)
    }

    return { requestConversion, confirmingUnsavedConversion, setConfirmingUnsavedConversion }
}
