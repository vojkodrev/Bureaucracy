import { useEffect, useRef, useState } from 'react'
import type { NavigateFunction } from 'react-router-dom'
import { getSelectedBusinessYear, setSelectedBusinessYear } from '@/lib/business-year'
import { fetchCurrentBusinessYear } from '@/lib/business-year-api'
import type { PriceQuoteConversionDraft } from '@/pages/price-quote/hooks/usePriceQuoteDraft'
import type { InvoiceDraft } from './useInvoiceDraft'

type Options = {
    draft: InvoiceDraft
    navigate: NavigateFunction
    allowNavigation: () => void
}

export function useInvoicePriceQuoteConversion({ draft, navigate, allowNavigation }: Options) {
    const [error, setError] = useState<string | null>(null)
    const pendingLookup = useRef<object | null>(null)

    useEffect(() => () => { pendingLookup.current = null }, [draft])

    const convertToPriceQuote = async () => {
        if (pendingLookup.current) return
        setError(null)
        const lookup = {}
        pendingLookup.current = lookup
        try {
            const currentYear = await fetchCurrentBusinessYear()
            if (pendingLookup.current !== lookup) return
            const convertedInvoice: PriceQuoteConversionDraft = {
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
            if (currentYear.code !== getSelectedBusinessYear()) {
                setSelectedBusinessYear(currentYear.code)
            }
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
