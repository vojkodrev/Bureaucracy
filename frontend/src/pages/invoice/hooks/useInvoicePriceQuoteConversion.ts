import { useEffect, useRef, useState } from 'react'
import type { NavigateFunction } from 'react-router-dom'
import { resolveDocumentTarget, selectDocumentTarget } from '@/lib/document-target'
import type { PriceQuoteConversionDraft } from '@/pages/price-quote/hooks/usePriceQuoteDraft'
import type { InvoiceDraft } from './useInvoiceDraft'

type Options = {
    draft: InvoiceDraft
    businessYear: number | null
    navigate: NavigateFunction
    allowNavigation: () => void
}

export function useInvoicePriceQuoteConversion({ draft, businessYear, navigate, allowNavigation }: Options) {
    const [error, setError] = useState<string | null>(null)
    const pendingLookup = useRef<object | null>(null)

    useEffect(() => () => { pendingLookup.current = null }, [draft, businessYear])

    const convertToPriceQuote = async () => {
        if (pendingLookup.current) return
        setError(null)
        const lookup = {}
        pendingLookup.current = lookup
        try {
            const target = await resolveDocumentTarget(draft.invoiceDate, businessYear)
            if (pendingLookup.current !== lookup) return
            const convertedInvoice: PriceQuoteConversionDraft = {
                issueDate: target.date,
                customerId: draft.customerId,
                customerName: draft.customerName,
                customerAddress: draft.customerAddress,
                customerPostalCode: draft.customerPostalCode,
                customerCity: draft.customerCity,
                customerCountry: draft.customerCountry,
                purchaseOrderNumber: draft.purchaseOrderNumber,
                introductoryText: draft.introductoryText,
                closingText: draft.closingText,
                items: draft.invoiceItems.map((item, index) => ({ ...item, id: -index - 1 })),
            }
            selectDocumentTarget(target)
            allowNavigation()
            navigate('/price-quote', { state: { convertedInvoice } })
        } catch (conversionError: unknown) {
            if (pendingLookup.current !== lookup) return
            setError(conversionError instanceof Error
                ? conversionError.message : 'Preparing the price quote draft failed')
        } finally {
            if (pendingLookup.current === lookup) pendingLookup.current = null
        }
    }

    return { convertToPriceQuote, error }
}
