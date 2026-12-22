import { getSelectedBusinessYear } from '@/lib/business-year'
import { apiFetch } from '@/lib/auth'

export type DocumentEmailFields = {
    recipient: string
    bcc: string
    subject: string
    message: string
    attachments: File[]
}

type ErrorResponse = { error?: string }
const graphqlUrl = import.meta.env.VITE_GRAPHQL_URL

export async function sendDocumentEmail(
    resource: 'invoices' | 'price-quotes' | 'credit-notes' | 'delivery-notes',
    documentNumber: string,
    fields: DocumentEmailFields,
): Promise<void> {
    const url = new URL(graphqlUrl)
    url.pathname = `/api/${resource}/${encodeURIComponent(documentNumber)}/email`
    url.search = ''
    url.hash = ''
    const form = new FormData()
    form.set('businessYear', getSelectedBusinessYear())
    form.set('recipient', fields.recipient)
    form.set('bcc', fields.bcc)
    form.set('subject', fields.subject)
    form.set('message', fields.message)
    fields.attachments.forEach((file) => form.append('attachments', file, file.name))
    const response = await apiFetch(url, { method: 'POST', body: form })
    const result = await response.json() as ErrorResponse
    if (!response.ok) throw new Error(result.error || `Sending email failed (${response.status})`)
}

export async function sendAccountingExportEmail(
    month: string,
    year: string,
    numberFrom: string,
    numberTo: string,
    fields: DocumentEmailFields,
): Promise<void> {
    const url = new URL(graphqlUrl)
    url.pathname = '/api/exports/accounting/email'
    url.search = ''
    url.hash = ''
    const form = new FormData()
    form.set('month', month)
    form.set('year', year)
    form.set('numberFrom', numberFrom)
    form.set('numberTo', numberTo)
    form.set('recipient', fields.recipient)
    form.set('bcc', fields.bcc)
    form.set('subject', fields.subject)
    form.set('message', fields.message)
    fields.attachments.forEach((file) => form.append('attachments', file, file.name))
    const response = await apiFetch(url, { method: 'POST', body: form })
    const result = await response.json() as ErrorResponse
    if (!response.ok) throw new Error(result.error || `Sending email failed (${response.status})`)
}
