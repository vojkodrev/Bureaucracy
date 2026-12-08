import { useState } from 'react'

export function useDocumentConversionGuard(isDocumentReady: boolean, isSaved: boolean) {
    const [confirmingUnsavedConversion, setConfirmingUnsavedConversion] = useState(false)

    const requestConversion = (convert: () => void) => {
        if (!isDocumentReady) return
        if (isSaved) convert()
        else setConfirmingUnsavedConversion(true)
    }

    return { requestConversion, confirmingUnsavedConversion, setConfirmingUnsavedConversion }
}
