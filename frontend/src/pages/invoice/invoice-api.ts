import { getSelectedBusinessYear } from '@/lib/business-year'
import { apiFetch } from '@/lib/auth'
import { dateAfterDays } from '@/lib/dates'
import { postGraphql } from '@/lib/graphql'
import type { InvoiceItem, InvoiceResponse, LatestInvoiceResponse } from '@/lib/invoice-types'
import { nextPaddedNumber } from '@/lib/numbers'

const graphqlUrl = import.meta.env.VITE_GRAPHQL_URL

const invoiceQuery = `
    query Invoice($businessYear: String!, $invoiceNumber: String!) {
        invoice(businessYear: $businessYear, invoiceNumber: $invoiceNumber) {
            id invoiceNumber amount creditedAmount creditNoteCount issueDate serviceDate dueDate paymentDate customerCode
            customerName customerAddress customerPostalCode customerCity customerCountry
            paidAmount purchaseOrderNumber deliveryNoteNumber introductoryText closingText zoi eor
            items {
                id sequence productCode productName unit taxCode taxRate unitPrice
                unitTaxAmount quantity discount netAmount grossAmount
            }
        }
    }
`

const invoiceExistsQuery = `
    query InvoiceExists($businessYear: String!, $invoiceNumber: String!) {
        invoice(businessYear: $businessYear, invoiceNumber: $invoiceNumber) { id }
    }
`

const customerInvoiceProductsQuery = `
    query CustomerInvoiceProducts($businessYear: String!, $customerId: String!) {
        customerInvoiceProducts(businessYear: $businessYear, customerId: $customerId) {
            id sequence productCode productName unit taxCode taxRate unitPrice
            unitTaxAmount quantity discount netAmount grossAmount
        }
    }
`

const latestInvoiceQuery = `
    query LatestInvoice($businessYear: String!) {
        searchInvoices(
            businessYear: $businessYear
            sortBy: "invoiceNumber"
            sortDirection: "desc"
            page: 1
            pageSize: 1
        ) { invoices { invoiceNumber } }
    }
`

const customerPaymentTermQuery = `
    query CustomerPaymentTerm($businessYear: String!, $customerId: String!) {
        customer(businessYear: $businessYear, customerId: $customerId) { paymentTerm }
    }
`

export const saveInvoiceMutation = `
    mutation SaveInvoice($businessYear: String!, $invoice: InvoiceInput!) {
        saveInvoice(businessYear: $businessYear, invoice: $invoice) { id invoiceNumber }
    }
`

export async function fetchInvoice(invoiceNumber: string, signal?: AbortSignal, businessYear = getSelectedBusinessYear()) {
    const result = await postGraphql<InvoiceResponse>(invoiceQuery, {
        businessYear, invoiceNumber,
    }, signal)
    if (!result.data?.invoice) throw new Error(`Invoice ${invoiceNumber} was not found`)
    return result.data.invoice
}

export async function fetchCustomerInvoiceProducts(businessYear: string, customerId: string, signal: AbortSignal) {
    const result = await postGraphql<{ data: { customerInvoiceProducts: InvoiceItem[] } }>(
        customerInvoiceProductsQuery, { businessYear, customerId }, signal,
    )
    return result.data.customerInvoiceProducts
}

export async function fetchInvoiceExists(
    invoiceNumber: string,
    businessYear = getSelectedBusinessYear(),
): Promise<boolean> {
    const result = await postGraphql<{
        data?: { invoice: { id: number } | null }
    }>(invoiceExistsQuery, {
        businessYear, invoiceNumber,
    })
    return result.data?.invoice != null
}

export async function fetchLatestInvoiceNumber(
    signal?: AbortSignal,
    businessYear = getSelectedBusinessYear(),
): Promise<string | undefined> {
    const result = await postGraphql<LatestInvoiceResponse>(latestInvoiceQuery, { businessYear }, signal)
    return result.data?.searchInvoices.invoices[0]?.invoiceNumber
}

export async function fetchNextInvoiceNumber(signal?: AbortSignal, businessYear = getSelectedBusinessYear()) {
    return nextPaddedNumber(await fetchLatestInvoiceNumber(signal, businessYear), 5)
}

export async function fetchCustomerPaymentTerm(customerId: string, businessYear: string, signal?: AbortSignal) {
    if (!customerId) return null
    const result = await postGraphql<{
        data?: { customer: { paymentTerm: number | null } | null }
        errors?: { message: string }[]
    }>(customerPaymentTermQuery, { businessYear, customerId }, signal)
    return result.data?.customer?.paymentTerm ?? null
}

export async function calculateInvoiceDueDate(
    customerId: string,
    invoiceDate?: Date,
    signal?: AbortSignal,
) {
    const paymentTerm = await fetchCustomerPaymentTerm(customerId, getSelectedBusinessYear(), signal)
    return dateAfterDays(invoiceDate, paymentTerm)
}

export function invoicePdfUrl(invoiceNumber: string, businessYear: string): string {
    const url = new URL(graphqlUrl)
    url.pathname = `/api/invoices/${encodeURIComponent(invoiceNumber)}/pdf`
    url.searchParams.set('businessYear', businessYear)
    url.searchParams.set('_', String(Date.now()))
    url.hash = ''
    return url.toString()
}

function invoiceXmlUrl(invoiceNumber: string, businessYear: string): string {
    const url = new URL(graphqlUrl)
    url.pathname = `/api/invoices/${encodeURIComponent(invoiceNumber)}/xml`
    url.searchParams.set('businessYear', businessYear)
    url.hash = ''
    return url.toString()
}

function invoiceHalcomUrl(invoiceNumber: string, businessYear: string): string {
    const url = new URL(graphqlUrl)
    url.pathname = `/api/invoices/${encodeURIComponent(invoiceNumber)}/halcom`
    url.searchParams.set('businessYear', businessYear)
    url.hash = ''
    return url.toString()
}

async function downloadInvoiceFile(url: string, fallbackFilename: string, exportName: string) {
    const response = await apiFetch(url)
    if (!response.ok) {
        const body = await response.json().catch(() => null) as { error?: string } | null
        throw new Error(body?.error ?? `${exportName} export failed (${response.status})`)
    }
    const disposition = response.headers.get('Content-Disposition') ?? ''
    const filename = disposition.match(/filename="([^"]+)"/)?.[1] ?? fallbackFilename
    const objectUrl = URL.createObjectURL(await response.blob())
    const link = document.createElement('a')
    link.href = objectUrl
    link.download = filename
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(objectUrl)
}

export async function downloadInvoiceXml(invoiceNumber: string, businessYear: string) {
    await downloadInvoiceFile(invoiceXmlUrl(invoiceNumber, businessYear), `invoice-${invoiceNumber}.xml`, 'XML')
}

export async function downloadInvoiceHalcom(invoiceNumber: string, businessYear: string) {
    await downloadInvoiceFile(invoiceHalcomUrl(invoiceNumber, businessYear), `invoice-${invoiceNumber}-halcom.zip`, 'Halcom')
}

export type InvoiceTaxConfirmation = { zoi: string; eor: string }

export async function confirmInvoiceTax(invoiceNumber: string, businessYear: string): Promise<InvoiceTaxConfirmation> {
    const url = new URL(graphqlUrl)
    url.pathname = `/api/invoices/${encodeURIComponent(invoiceNumber)}/tax-confirmation`
    url.search = ''
    url.hash = ''
    const form = new FormData()
    form.set('businessYear', businessYear)
    const response = await apiFetch(url, { method: 'POST', body: form })
    const body = await response.json().catch(() => null) as (InvoiceTaxConfirmation & { error?: string }) | null
    if (!response.ok) throw new Error(body?.error ?? `Tax confirmation failed (${response.status})`)
    if (!body?.zoi || !body.eor) throw new Error('Tax confirmation response is incomplete')
    return body
}

export async function postSaveInvoice(variables: Record<string, unknown>) {
    return postGraphql<{
        data?: { saveInvoice: { id: number; invoiceNumber: string } }
        errors?: { message: string }[]
    }>(saveInvoiceMutation, variables)
}

export async function postSaveInvoiceClosingText(invoiceId: number, closingText: string | null) {
    const result = await postGraphql<{ data?: { saveInvoiceClosingText: boolean } }>(`
        mutation SaveInvoiceClosingText($businessYear: String!, $invoiceId: Int!, $closingText: String) {
            saveInvoiceClosingText(businessYear: $businessYear, invoiceId: $invoiceId, closingText: $closingText)
        }
    `, { businessYear: getSelectedBusinessYear(), invoiceId, closingText })
    if (!result.data?.saveInvoiceClosingText) throw new Error('Saving invoice closing text failed')
}

export async function postDeleteInvoice(invoiceId: number) {
    const result = await postGraphql<{ data?: { deleteInvoice: boolean } }>(`
        mutation DeleteInvoice($businessYear: String!, $invoiceId: Int!) {
            deleteInvoice(businessYear: $businessYear, invoiceId: $invoiceId)
        }
    `, { businessYear: getSelectedBusinessYear(), invoiceId })
    if (!result.data?.deleteInvoice) throw new Error('Deleting invoice failed')
}
