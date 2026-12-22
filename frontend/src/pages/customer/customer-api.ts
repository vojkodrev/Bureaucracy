import type { Customer } from '@/lib/customer-types'
import { emptyToNull } from '@/lib/form-input'
import { postGraphql } from '@/lib/graphql'
import { nextPaddedNumber, numberOrNull } from '@/lib/numbers'
import type { CustomerDraft } from './customer-draft'

const customerFields = `
    id customerId name address postalCode city country contact email phone
    taxNumber registrationNumber iban bic paymentTerm discount
`

export async function fetchCustomer(businessYear: string, customerId: string, signal?: AbortSignal) {
    const result = await postGraphql<{ data?: { customer: Customer | null } }>(`
        query Customer($businessYear: String!, $customerId: String!) {
            customer(businessYear: $businessYear, customerId: $customerId) { ${customerFields} }
        }
    `, { businessYear, customerId }, signal)
    return result.data?.customer ?? null
}

export async function fetchNextCustomerId(businessYear: string, signal?: AbortSignal) {
    const result = await postGraphql<{ data?: { searchCustomers: { customers: Pick<Customer, 'customerId'>[] } } }>(`
        query LatestCustomer($businessYear: String!) {
            searchCustomers(businessYear: $businessYear, sortBy: "customerId", sortDirection: "desc", page: 1, pageSize: 1) {
                customers { customerId }
            }
        }
    `, { businessYear }, signal)
    return nextPaddedNumber(result.data?.searchCustomers.customers[0]?.customerId, 4)
}

export async function postSaveCustomer(businessYear: string, id: number | null, draft: CustomerDraft) {
    const result = await postGraphql<{ data?: { saveCustomer: Customer } }>(`
        mutation SaveCustomer($businessYear: String!, $customer: CustomerInput!) {
            saveCustomer(businessYear: $businessYear, customer: $customer) { ${customerFields} }
        }
    `, {
        businessYear,
        customer: {
            id, customerId: draft.customerId.trim(),
            name: emptyToNull(draft.name), address: emptyToNull(draft.address),
            postalCode: emptyToNull(draft.postalCode), city: emptyToNull(draft.city),
            country: emptyToNull(draft.country), contact: emptyToNull(draft.contact),
            email: emptyToNull(draft.email), phone: emptyToNull(draft.phone),
            taxNumber: draft.taxNumber.trim(),
            registrationNumber: emptyToNull(draft.registrationNumber),
            iban: emptyToNull(draft.iban), bic: emptyToNull(draft.bic),
            paymentTerm: numberOrNull(draft.paymentTerm), discount: numberOrNull(draft.discount),
        },
    })
    if (!result.data?.saveCustomer) throw new Error('Saving customer returned no customer')
    return result.data.saveCustomer
}

export async function postDeleteCustomer(businessYear: string, customerId: number) {
    const result = await postGraphql<{ data?: { deleteCustomer: boolean } }>(`
        mutation DeleteCustomer($businessYear: String!, $customerId: Int!) {
            deleteCustomer(businessYear: $businessYear, customerId: $customerId)
        }
    `, { businessYear, customerId })
    if (!result.data?.deleteCustomer) throw new Error('Deleting customer failed')
}
