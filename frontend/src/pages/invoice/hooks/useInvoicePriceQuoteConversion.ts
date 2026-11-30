import type { NavigateFunction } from 'react-router-dom'
import type { PriceQuoteConversionDraft } from '@/pages/price-quote/hooks/usePriceQuoteDraft'
import type { InvoiceDraft } from './useInvoiceDraft'

type Options = {
    draft: InvoiceDraft
    navigate: NavigateFunction
    allowNavigation: () => void
}

export function useInvoicePriceQuoteConversion({ draft, navigate, allowNavigation }: Options) {
    const convertToPriceQuote = () => {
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
        allowNavigation()
        navigate('/price-quote', { state: { convertedInvoice } })
    }

    return { convertToPriceQuote }
}
