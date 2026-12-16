import type { InvoiceItem } from '@/lib/invoice-types'
import type { InvoiceDraft } from './hooks/useInvoiceDraft'

export type InvoiceForCreditNote = {
    customerId: string
    customerName: string
    customerAddress: string
    customerPostalCode: string
    customerCity: string
    customerCountry: string
    introductoryText: string
    closingText: string
    purchaseOrderNumber: string
    items: InvoiceItem[]
}

export function invoiceForCreditNote(draft: InvoiceDraft): InvoiceForCreditNote {
    const invoiceNumber = draft.invoiceNumber.trim()
    if (!invoiceNumber) {
        throw new Error('Enter an invoice number before converting it')
    }

    return {
        customerId: draft.customerId,
        customerName: draft.customerName,
        customerAddress: draft.customerAddress,
        customerPostalCode: draft.customerPostalCode,
        customerCity: draft.customerCity,
        customerCountry: draft.customerCountry,
        introductoryText: draft.introductoryText,
        closingText: draft.closingText,
        purchaseOrderNumber: draft.purchaseOrderNumber,
        items: draft.invoiceItems.map((item) => ({
            ...item,
            quantity: item.quantity == null ? null : -item.quantity,
            netAmount: item.netAmount == null ? null : -item.netAmount,
            grossAmount: item.grossAmount == null ? null : -item.grossAmount,
            originalInvoiceNumber: invoiceNumber,
        })),
    }
}
