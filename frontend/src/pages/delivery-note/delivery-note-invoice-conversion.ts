import { dateForInput } from '@/lib/dates'
import type { InvoiceItem } from '@/lib/invoice-types'
import { fetchInvoiceExists } from '../invoice/invoice-api'
import type { DeliveryNoteDraft } from './hooks/useDeliveryNoteDraft'

export function invoiceNumberFromDeliveryNote(number: string): string {
    const trimmedNumber = number.trim()
    if (trimmedNumber.toLowerCase() === 'new') return ''
    return /^\d+$/.test(trimmedNumber) ? trimmedNumber.padStart(5, '0') : trimmedNumber
}

export async function findExistingInvoice(
    deliveryNoteNumber: string,
    businessYearCode: string,
): Promise<string | null> {
    const invoiceNumber = invoiceNumberFromDeliveryNote(deliveryNoteNumber)
    if (!invoiceNumber) return null
    const candidates = new Set([
        invoiceNumber, deliveryNoteNumber.trim(), invoiceNumber.replace(/^0+(?=\d+$)/, ''),
    ])
    for (const candidate of candidates) {
        if (await fetchInvoiceExists(candidate, businessYearCode)) return candidate
    }
    return null
}

export type DeliveryNoteForInvoice = {
    invoiceNumber?: string
    invoiceDate: Date
    deliveryNoteNumber: string
    deliveryDate?: string
    customerId: string
    customerName: string
    customerAddress: string
    customerPostalCode: string
    customerCity: string
    customerCountry: string
    purchaseOrderNumber: string
    introductoryText: string
    closingText: string
    items: InvoiceItem[]
}

export function deliveryNoteForInvoice(
    draft: DeliveryNoteDraft,
    businessYear: number | null,
    invoiceNumber: string,
    invoiceDate: Date,
): DeliveryNoteForInvoice {
    if (businessYear == null) {
        throw new Error('The delivery note business year is not available')
    }
    const number = draft.deliveryNoteNumber.trim()
    const normalizedNumber = /^\d+$/.test(number)
        ? number.replace(/^0+(?=\d)/, '')
        : number
    return {
        invoiceNumber,
        invoiceDate,
        deliveryNoteNumber: `${normalizedNumber}/${businessYear}`,
        deliveryDate: draft.deliveryDate && dateForInput(draft.deliveryDate),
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
}
