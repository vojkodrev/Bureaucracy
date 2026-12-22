import { postGraphql } from '@/lib/graphql'
import type { InvoiceItem } from '@/lib/invoice-types'

export const documentTypeLabels = {
    INVOICE: 'Invoice',
    CREDIT_NOTE: 'Credit note',
    DELIVERY_NOTE: 'Delivery note',
    PRICE_QUOTE: 'Price quote',
}

export type DocumentType = keyof typeof documentTypeLabels

const customerProductHistoryQuery = `
    query CustomerProductHistory($businessYear: String!, $customerId: String!, $documentType: DocumentType!) {
        customerProductHistory(businessYear: $businessYear, customerId: $customerId, documentType: $documentType) {
            id sequence productCode productName unit taxCode taxRate unitPrice
            unitTaxAmount quantity discount netAmount grossAmount
        }
    }
`

export async function fetchCustomerProductHistory(
    businessYear: string,
    customerId: string,
    documentType: DocumentType,
    signal: AbortSignal,
) {
    const result = await postGraphql<{ data: { customerProductHistory: InvoiceItem[] } }>(
        customerProductHistoryQuery, { businessYear, customerId, documentType }, signal,
    )
    return result.data.customerProductHistory
}
