import { dateForApi } from '@/lib/dates'
import type { InvoiceItem } from '@/lib/invoice-types'
import { fetchDeliveryNoteExists } from '@/pages/delivery-note-search/delivery-note-search-api'
import type { InvoiceDraft } from './hooks/useInvoiceDraft'

function stripReferenceYear(reference: string): string {
    return reference.trim().replace(/(.+)\/[1-9]\d{3}$/, '$1').trim()
}

export function deliveryNoteNumberFromInvoiceReference(reference: string, invoiceNumber = ''): string {
    const number = stripReferenceYear(reference)
    if (number.toLowerCase() === 'new') return invoiceNumber.trim()
    return /^\d+$/.test(number) ? number.padStart(5, '0') : number
}

export async function findExistingDeliveryNote(
    reference: string,
    businessYearCode: string,
): Promise<string | null> {
    const paddedNumber = deliveryNoteNumberFromInvoiceReference(reference)
    if (!paddedNumber) return null
    const number = stripReferenceYear(reference)
    const candidates = new Set([paddedNumber, number])

    for (const candidate of candidates) {
        if (await fetchDeliveryNoteExists(candidate, businessYearCode)) {
            return candidate
        }
    }
    return null
}

export type InvoiceForDeliveryNote = {
    deliveryNoteNumber?: string
    serviceDate?: string | null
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

export function invoiceForDeliveryNote(draft: InvoiceDraft, deliveryNoteNumber: string, useToday = false): InvoiceForDeliveryNote {
    return {
        deliveryNoteNumber,
        serviceDate: dateForApi(useToday ? new Date() : draft.serviceDate),
        customerId: draft.customerId,
        customerName: draft.customerName,
        customerAddress: draft.customerAddress,
        customerPostalCode: draft.customerPostalCode,
        customerCity: draft.customerCity,
        customerCountry: draft.customerCountry,
        introductoryText: draft.introductoryText,
        closingText: draft.closingText,
        purchaseOrderNumber: draft.purchaseOrderNumber,
        items: draft.invoiceItems,
    }
}
