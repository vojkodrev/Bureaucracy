import { getSelectedBusinessYear } from '@/lib/business-year'
import { optionalDate } from '@/lib/dates'
import { postGraphql } from '@/lib/graphql'
import { nextPaddedNumber } from '@/lib/numbers'
import {
    defaultPage,
    defaultPageSize,
    maximumPageSize,
    positiveInteger,
} from '@/lib/pagination'
import type {
    DeliveryNote,
    DeliveryNotePage,
    DeliveryNoteSearchCriteria,
} from './types'

const graphqlUrl = import.meta.env.VITE_GRAPHQL_URL

const searchQuery = `
    query SearchDeliveryNotes(
        $businessYear: String!
        $deliveryNoteNumber: String
        $deliveryNoteNumberFrom: String
        $deliveryNoteNumberTo: String
        $customerId: String
        $customerName: String
        $productCode: String
        $productName: String
        $issuedFrom: Time
        $issuedTo: Time
        $sortBy: String
        $sortDirection: String
        $page: Int
        $pageSize: Int
    ) {
        searchDeliveryNotes(
            businessYear: $businessYear
            deliveryNoteNumber: $deliveryNoteNumber
            deliveryNoteNumberFrom: $deliveryNoteNumberFrom
            deliveryNoteNumberTo: $deliveryNoteNumberTo
            customerId: $customerId
            customerName: $customerName
            productCode: $productCode
            productName: $productName
            issuedFrom: $issuedFrom
            issuedTo: $issuedTo
            sortBy: $sortBy
            sortDirection: $sortDirection
            page: $page
            pageSize: $pageSize
        ) {
            deliveryNotes {
                id deliveryNoteNumber issueDate deliveryDate
                customerCode customerName currency amount withoutAmounts
            }
            totalCount page pageSize totalPages
        }
    }
`

const noteQuery = `
    query DeliveryNote(
        $businessYear: String!
        $deliveryNoteNumber: String!
    ) {
        deliveryNote(
            businessYear: $businessYear
            deliveryNoteNumber: $deliveryNoteNumber
        ) {
            id deliveryNoteNumber issueDate deliveryDate
            customerCode customerName customerAddress
            customerPostalCode customerCity customerCountry
            amount introductoryText closingText purchaseOrderNumber withoutAmounts
            items {
                id sequence productCode productName unit taxCode taxRate
                unitPrice unitTaxAmount quantity discount netAmount grossAmount
            }
        }
    }
`

const latestQuery = `
    query LatestDeliveryNote($businessYear: String!) {
        searchDeliveryNotes(
            businessYear: $businessYear
            sortBy: "deliveryNoteNumber"
            sortDirection: "desc"
            page: 1
            pageSize: 1
        ) {
            deliveryNotes { deliveryNoteNumber }
        }
    }
`

const saveMutation = `
    mutation SaveDeliveryNote(
        $businessYear: String!
        $deliveryNote: DeliveryNoteInput!
    ) {
        saveDeliveryNote(
            businessYear: $businessYear
            deliveryNote: $deliveryNote
        ) {
            id deliveryNoteNumber
        }
    }
`

const optional = (value: string) => value || null

export async function fetchDeliveryNotes(
    search: DeliveryNoteSearchCriteria,
    signal?: AbortSignal,
): Promise<DeliveryNotePage> {
    const result = await postGraphql<{
        data?: { searchDeliveryNotes: DeliveryNotePage }
    }>(searchQuery, {
        businessYear: getSelectedBusinessYear(),
        deliveryNoteNumber: optional(search.deliveryNoteNumber),
        deliveryNoteNumberFrom: optional(search.deliveryNoteNumberFrom),
        deliveryNoteNumberTo: optional(search.deliveryNoteNumberTo),
        customerId: optional(search.customerId),
        customerName: optional(search.customerName),
        productCode: optional(search.productCode),
        productName: optional(search.productName),
        issuedFrom: optionalDate(search.from),
        issuedTo: optionalDate(search.to),
        sortBy: optional(search.sortBy),
        sortDirection: optional(search.sortDirection),
        page: positiveInteger(search.page, defaultPage),
        pageSize: Math.min(
            positiveInteger(search.pageSize, defaultPageSize),
            maximumPageSize,
        ),
    }, signal)
    if (!result.data) {
        throw new Error('Delivery note search returned no data')
    }
    return result.data.searchDeliveryNotes
}

export async function fetchDeliveryNote(
    deliveryNoteNumber: string,
    signal?: AbortSignal,
    businessYear = getSelectedBusinessYear(),
): Promise<DeliveryNote> {
    const result = await postGraphql<{
        data?: { deliveryNote: DeliveryNote | null }
    }>(noteQuery, {
        businessYear,
        deliveryNoteNumber,
    }, signal)
    if (!result.data?.deliveryNote) {
        throw new Error(`Delivery note ${deliveryNoteNumber} was not found`)
    }
    return result.data.deliveryNote
}

export async function fetchDeliveryNoteExists(
    deliveryNoteNumber: string,
    businessYear = getSelectedBusinessYear(),
): Promise<boolean> {
    const result = await postGraphql<{
        data?: { deliveryNote: Pick<DeliveryNote, 'id'> | null }
    }>(noteQuery, {
        businessYear,
        deliveryNoteNumber,
    })
    if (!result.data || result.data.deliveryNote === undefined) {
        throw new Error('Checking for an existing delivery note returned no result')
    }
    return result.data.deliveryNote !== null
}

export async function fetchLatestDeliveryNoteNumber(
    signal?: AbortSignal,
    businessYear = getSelectedBusinessYear(),
): Promise<string | undefined> {
    const result = await postGraphql<{
        data?: {
            searchDeliveryNotes: {
                deliveryNotes: { deliveryNoteNumber: string }[]
            }
        }
    }>(latestQuery, { businessYear }, signal)
    return result.data?.searchDeliveryNotes
        .deliveryNotes[0]?.deliveryNoteNumber
}

export async function fetchNextDeliveryNoteNumber(
    signal?: AbortSignal,
    businessYear = getSelectedBusinessYear(),
): Promise<string> {
    const latest = await fetchLatestDeliveryNoteNumber(signal, businessYear)
    return nextPaddedNumber(latest, 5)
}

export async function saveDeliveryNote(
    deliveryNote: Record<string, unknown>,
) {
    return postGraphql<{
        data?: {
            saveDeliveryNote: {
                id: number
                deliveryNoteNumber: string
            }
        }
    }>(saveMutation, {
        businessYear: getSelectedBusinessYear(),
        deliveryNote,
    })
}

export async function deleteDeliveryNote(deliveryNoteId: number) {
    const result = await postGraphql<{ data?: { deleteDeliveryNote: boolean } }>(`
        mutation DeleteDeliveryNote($businessYear: String!, $deliveryNoteId: Int!) {
            deleteDeliveryNote(businessYear: $businessYear, deliveryNoteId: $deliveryNoteId)
        }
    `, { businessYear: getSelectedBusinessYear(), deliveryNoteId })
    if (!result.data?.deleteDeliveryNote) throw new Error('Deleting delivery note failed')
}

export async function moveDeliveryNote(
    deliveryNoteId: number,
    targetBusinessYear: string,
): Promise<string> {
    const result = await postGraphql<{ data?: { moveDeliveryNote: string } }>(`
        mutation MoveDeliveryNote($businessYear: String!, $deliveryNoteId: Int!, $targetBusinessYear: String!) {
            moveDeliveryNote(businessYear: $businessYear, deliveryNoteId: $deliveryNoteId, targetBusinessYear: $targetBusinessYear)
        }
    `, { businessYear: getSelectedBusinessYear(), deliveryNoteId, targetBusinessYear })
    if (!result.data?.moveDeliveryNote) throw new Error('Moving delivery note failed')
    return result.data.moveDeliveryNote
}

export function deliveryNotePdfUrl(number: string): string {
    const url = new URL(graphqlUrl)
    url.pathname = `/api/delivery-notes/${encodeURIComponent(number)}/pdf`
    url.searchParams.set('businessYear', getSelectedBusinessYear())
    url.searchParams.set('_', String(Date.now()))
    url.hash = ''
    return url.toString()
}
