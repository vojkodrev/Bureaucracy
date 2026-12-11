import { useState } from 'react'
import type { NavigateFunction } from 'react-router-dom'
import type { PriceQuoteConversionDraft, PriceQuoteDraft } from './usePriceQuoteDraft'

type Options = {
    draft: PriceQuoteDraft
    navigate: NavigateFunction
    allowNavigation: () => void
}

export function usePriceQuoteInvoiceConversion({ draft, navigate, allowNavigation }: Options) {
    const [error, setError] = useState<string | null>(null)

    const convertToInvoice = () => {
        try {
            const priceQuoteConversion: PriceQuoteConversionDraft = {
                customerId: draft.customerId,
                customerName: draft.customerName,
                customerAddress: draft.customerAddress,
                customerPostalCode: draft.customerPostalCode,
                customerCity: draft.customerCity,
                customerCountry: draft.customerCountry,
                purchaseOrderNumber: draft.purchaseOrderNumber,
                introductoryText: draft.introductoryText,
                closingText: draft.closingText,
                items: draft.items,
            }
            setError(null)
            allowNavigation()
            navigate('/invoice', { state: { priceQuoteConversion } })
        } catch (conversionError: unknown) {
            setError(conversionError instanceof Error
                ? conversionError.message : 'Preparing the invoice draft failed')
        }
    }

    return { convertToInvoice, error }
}
