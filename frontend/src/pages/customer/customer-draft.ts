import type { Customer } from '@/lib/customer-types'

export type CustomerDraft = {
    customerId: string
    name: string
    address: string
    postalCode: string
    city: string
    country: string
    contact: string
    email: string
    phone: string
    taxNumber: string
    registrationNumber: string
    iban: string
    bic: string
    paymentTerm: string
    discount: string
}

export type CustomerFieldsProps = {
    draft: CustomerDraft
    setField: (field: keyof CustomerDraft, value: string) => void
}

export function customerDraft(customer?: Customer): CustomerDraft {
    return {
        customerId: customer?.customerId ?? '', name: customer?.name ?? '',
        address: customer?.address ?? '', postalCode: customer?.postalCode ?? '',
        city: customer?.city ?? '', country: customer?.country ?? '',
        contact: customer?.contact ?? '', email: customer?.email ?? '',
        phone: customer?.phone ?? '', taxNumber: customer?.taxNumber ?? '',
        registrationNumber: customer?.registrationNumber ?? '',
        iban: customer?.iban ?? '', bic: customer?.bic ?? '',
        paymentTerm: customer?.paymentTerm == null ? '' : String(customer.paymentTerm),
        discount: customer?.discount == null ? '' : String(customer.discount),
    }
}
