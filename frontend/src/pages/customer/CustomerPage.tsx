import { useEffect, useRef, useState } from 'react'
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts'
import { useRecordDelete } from '@/hooks/useRecordDelete'
import { postGraphql } from '@/lib/graphql'
import { useBlocker, useNavigate, useParams } from 'react-router-dom'
import CountryComboboxField from '@/components/CountryComboboxField'
import DuplicateIdentifierAlert from '@/components/DuplicateIdentifierAlert'
import ErrorAlert from '@/components/ErrorAlert'
import {
    AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
    AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { NumberInput } from '@/components/ui/number-input'
import { getSelectedBusinessYear } from '@/lib/business-year'
import type { Customer } from '@/lib/customer-types'
import { emptyToNull } from '@/lib/form-input'
import { nextPaddedNumber, numberOrNull } from '@/lib/numbers'
import { toast } from '@/lib/toast'
import CustomerMenu from './CustomerMenu'
import UnsavedCustomerAlert from './UnsavedCustomerAlert'

type CustomerResponse = { data?: { customer: Customer | null }; errors?: { message: string }[] }
type SaveCustomerResponse = { data?: { saveCustomer: Customer }; errors?: { message: string }[] }
type LatestCustomerResponse = {
    data?: { searchCustomers: { customers: Pick<Customer, 'customerId'>[] } }
    errors?: { message: string }[]
}
type LoadResult = { requestKey: string; error: string | null }

type CustomerDraft = {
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

const customerFields = `
    id customerId name address postalCode city country contact email phone
    taxNumber registrationNumber iban bic paymentTerm discount
`
const customerQuery = `
    query Customer($businessYear: String!, $customerId: String!) {
        customer(businessYear: $businessYear, customerId: $customerId) { ${customerFields} }
    }
`
const latestCustomerQuery = `
    query LatestCustomer($businessYear: String!) {
        searchCustomers(businessYear: $businessYear, sortBy: "customerId", sortDirection: "desc", page: 1, pageSize: 1) {
            customers { customerId }
        }
    }
`
const saveCustomerMutation = `
    mutation SaveCustomer($businessYear: String!, $customer: CustomerInput!) {
        saveCustomer(businessYear: $businessYear, customer: $customer) { ${customerFields} }
    }
`

function customerDraft(customer?: Customer | null): CustomerDraft {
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

function isOptionalNumberInRange(value: string, minimum: number, maximum: number): boolean {
    if (!value.trim()) return true
    const number = Number(value)
    return Number.isFinite(number) && number >= minimum && number <= maximum
}

function isOptionalIntegerInRange(value: string, minimum: number, maximum: number): boolean {
    if (!value.trim()) return true
    const number = Number(value)
    return Number.isInteger(number) && number >= minimum && number <= maximum
}

async function fetchNextCustomerId(signal?: AbortSignal): Promise<string> {
    const result = await postGraphql<LatestCustomerResponse>(latestCustomerQuery, {
        businessYear: getSelectedBusinessYear(),
    }, signal)
    return nextPaddedNumber(result.data?.searchCustomers.customers[0]?.customerId, 4)
}

async function postDeleteCustomer(businessYear: string, customerId: number) {
    const result = await postGraphql<{ data?: { deleteCustomer: boolean } }>(`
        mutation DeleteCustomer($businessYear: String!, $customerId: Int!) {
            deleteCustomer(businessYear: $businessYear, customerId: $customerId)
        }
    `, { businessYear, customerId })
    if (!result.data?.deleteCustomer) throw new Error('Deleting customer failed')
}

function CustomerPage() {
    const { customerId: routeCustomerId } = useParams()
    const navigate = useNavigate()
    const allowNextNavigationRef = useRef(false)
    const preserveDuplicateRef = useRef(false)
    const [customerRecord, setCustomerRecord] = useState<{ id: number; businessYear: string } | null>(null)
    const customerRecordId = customerRecord?.id ?? null
    const [draft, setDraft] = useState<CustomerDraft>(() => customerDraft())
    const [cleanDraft, setCleanDraft] = useState(JSON.stringify(customerDraft()))
    const [reloadVersion, setReloadVersion] = useState(0)
    const [isSaving, setIsSaving] = useState(false)
    const [isDuplicating, setIsDuplicating] = useState(false)
    const [saveError, setSaveError] = useState<string | null>(null)
    const [duplicateError, setDuplicateError] = useState<string | null>(null)
    const [confirmingRevert, setConfirmingRevert] = useState(false)
    const [confirmingDuplicate, setConfirmingDuplicate] = useState(false)
    const [duplicateIdWarning, setDuplicateIdWarning] = useState(false)
    const requestKey = `${routeCustomerId ?? ''}:${reloadVersion}`
    const [loadResult, setLoadResult] = useState<LoadResult>({ requestKey: '__initial__', error: null })
    const isLoading = Boolean(routeCustomerId) && loadResult.requestKey !== requestKey
    const loadError = loadResult.requestKey === requestKey ? loadResult.error : null
    const deletion = useRecordDelete({
        recordCode: routeCustomerId, recordId: customerRecordId,
        recordName: 'Customer', searchPath: '/customers/search',
        deleteRecord: (id) => postDeleteCustomer(customerRecord?.businessYear ?? '', id),
        disabled: isLoading || Boolean(loadError) || isSaving || isDuplicating,
        allowNavigation: () => { allowNextNavigationRef.current = true },
        navigate,
    })
    const hasUnsavedChanges = JSON.stringify(draft) !== cleanDraft
    const taxNumber = draft.taxNumber.trim()
    const invalidTaxNumber = !/^[A-Z0-9]{1,20}$/.test(taxNumber)
    const canSave = Boolean(draft.customerId.trim() && draft.name.trim()) &&
        !invalidTaxNumber &&
        isOptionalIntegerInRange(draft.paymentTerm, 0, 32767) &&
        isOptionalNumberInRange(draft.discount, 0, 100) && !isLoading && !loadError && !isDuplicating &&
        !deletion.dialogOpen && !deletion.isDeleting
    const blocker = useBlocker(({ currentLocation, nextLocation }) =>
        !allowNextNavigationRef.current && hasUnsavedChanges &&
        (currentLocation.pathname !== nextLocation.pathname ||
            currentLocation.search !== nextLocation.search || currentLocation.hash !== nextLocation.hash),
    )

    useEffect(() => {
        if (!routeCustomerId) {
            if (preserveDuplicateRef.current) {
                preserveDuplicateRef.current = false
                setLoadResult({ requestKey, error: null })
                allowNextNavigationRef.current = false
                return
            }
            const emptyDraft = customerDraft()
            setCustomerRecord(null)
            setDraft(emptyDraft)
            setCleanDraft(JSON.stringify(emptyDraft))
            setSaveError(null)
            setLoadResult({ requestKey, error: null })
            allowNextNavigationRef.current = false
            const abortController = new AbortController()
            void fetchNextCustomerId(abortController.signal).then((nextCustomerId) => {
                const newDraft = { ...emptyDraft, customerId: nextCustomerId }
                setDraft(newDraft)
                setCleanDraft(JSON.stringify(newDraft))
            }).catch((requestError: unknown) => {
                if (!(requestError instanceof DOMException && requestError.name === 'AbortError')) console.error(requestError)
            })
            return () => abortController.abort()
        }

        const abortController = new AbortController()
        const businessYear = getSelectedBusinessYear()
        void postGraphql<CustomerResponse>(customerQuery, {
            businessYear, customerId: routeCustomerId,
        }, abortController.signal).then((result) => {
            if (!result.data?.customer) throw new Error(`Customer ${routeCustomerId} was not found`)
            const loadedDraft = customerDraft(result.data.customer)
            setCustomerRecord({ id: result.data.customer.id, businessYear })
            setDraft(loadedDraft)
            setCleanDraft(JSON.stringify(loadedDraft))
            setLoadResult({ requestKey, error: null })
            allowNextNavigationRef.current = false
        }).catch((requestError: unknown) => {
            if (requestError instanceof DOMException && requestError.name === 'AbortError') return
            setLoadResult({ requestKey, error: requestError instanceof Error ? requestError.message : 'Loading customer failed' })
        })
        return () => abortController.abort()
    }, [requestKey, routeCustomerId])

    const setField = (field: keyof CustomerDraft, value: string) => {
        setDraft((current) => ({ ...current, [field]: value }))
    }

    const saveCustomer = async () => {
        if (!canSave || isSaving) return
        const isCreating = customerRecordId == null
        const businessYear = getSelectedBusinessYear()
        setIsSaving(true)
        setSaveError(null)
        setDuplicateError(null)
        try {
            if (isCreating) {
                const result = await postGraphql<CustomerResponse>(customerQuery, {
                    businessYear, customerId: draft.customerId.trim(),
                })
                if (result.data?.customer) {
                    setDuplicateIdWarning(true)
                    return
                }
            }
            const result = await postGraphql<SaveCustomerResponse>(saveCustomerMutation, {
                businessYear,
                customer: {
                    id: customerRecordId, customerId: draft.customerId.trim(),
                    name: emptyToNull(draft.name), address: emptyToNull(draft.address),
                    postalCode: emptyToNull(draft.postalCode), city: emptyToNull(draft.city),
                    country: emptyToNull(draft.country), contact: emptyToNull(draft.contact),
                    email: emptyToNull(draft.email), phone: emptyToNull(draft.phone),
                    taxNumber,
                    registrationNumber: emptyToNull(draft.registrationNumber),
                    iban: emptyToNull(draft.iban), bic: emptyToNull(draft.bic),
                    paymentTerm: numberOrNull(draft.paymentTerm), discount: numberOrNull(draft.discount),
                },
            })
            if (!result.data?.saveCustomer) throw new Error('Saving customer returned no customer')
            const savedCustomer = result.data.saveCustomer
            const savedDraft = customerDraft(savedCustomer)
            setCustomerRecord({ id: savedCustomer.id, businessYear })
            setDraft(savedDraft)
            setCleanDraft(JSON.stringify(savedDraft))
            toast.add({
                title: 'Customer saved',
                description: `${savedCustomer.customerId} was ${isCreating ? 'created' : 'updated'} successfully.`,
                type: 'success',
            })
            if (routeCustomerId === savedCustomer.customerId) {
                setReloadVersion((version) => version + 1)
            } else {
                allowNextNavigationRef.current = true
                navigate(`/customer/${encodeURIComponent(savedCustomer.customerId ?? '')}`)
            }
        } catch (requestError: unknown) {
            setSaveError(requestError instanceof Error ? requestError.message : 'Saving customer failed')
        } finally {
            setIsSaving(false)
        }
    }

    const performRevert = () => {
        setConfirmingRevert(false)
        setSaveError(null)
        setDuplicateError(null)
        if (routeCustomerId) {
            setReloadVersion((version) => version + 1)
        } else {
            const emptyDraft = customerDraft()
            setDraft(emptyDraft)
            setCleanDraft(JSON.stringify(emptyDraft))
        }
        toast.add({
            title: 'Customer reverted',
            description: routeCustomerId
                ? `${routeCustomerId} was restored to its last saved version.`
                : 'The new customer form was cleared.',
            type: 'success',
        })
    }

    const performDuplicate = async () => {
        if (customerRecordId == null || isDuplicating) return
        setConfirmingDuplicate(false)
        setIsDuplicating(true)
        setDuplicateError(null)
        try {
            const nextCustomerId = await fetchNextCustomerId()
            setCustomerRecord(null)
            setDraft((current) => ({ ...current, customerId: nextCustomerId }))
            preserveDuplicateRef.current = true
            allowNextNavigationRef.current = true
            navigate('/customer')
            toast.add({
                title: 'Customer duplicated',
                description: `Customer ID ${nextCustomerId} has been assigned to the new unsaved copy. ` +
                    'You can review and edit it before saving.',
                type: 'info',
            })
        } catch (requestError: unknown) {
            setDuplicateError(requestError instanceof Error
                ? requestError.message
                : 'Duplicating customer failed')
        } finally {
            setIsDuplicating(false)
        }
    }

    const duplicateCustomer = () => {
        if (customerRecordId == null || isDuplicating) return
        if (hasUnsavedChanges) {
            setConfirmingDuplicate(true)
            return
        }
        void performDuplicate()
    }

    useKeyboardShortcuts({ onSave: saveCustomer })

    useEffect(() => {
        if (!hasUnsavedChanges) return
        const handleBeforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault() }
        window.addEventListener('beforeunload', handleBeforeUnload)
        return () => window.removeEventListener('beforeunload', handleBeforeUnload)
    }, [hasUnsavedChanges])

    return (
        <div className="max-w-5xl p-4">
            {(loadError || saveError || duplicateError || deletion.error) && (
                <div className="mb-6 space-y-2">
                    {loadError && (
                        <ErrorAlert
                            title="Customer could not be loaded"
                            description="The customer data could not be retrieved."
                            error={loadError}
                        />
                    )}
                    {saveError && (
                        <ErrorAlert
                            title="Customer could not be saved"
                            description="Your changes were not saved."
                            error={saveError}
                        />
                    )}
                    {duplicateError && (
                        <ErrorAlert
                            title="Customer could not be duplicated"
                            description="The new customer copy could not be prepared."
                            error={duplicateError}
                        />
                    )}
                    {deletion.error && (
                        <ErrorAlert
                            title="Customer could not be deleted"
                            description={`The request to delete customer ${routeCustomerId} failed.`}
                            error={deletion.error}
                        />
                    )}
                </div>
            )}
            <CustomerMenu
                canSave={canSave}
                canRevert={hasUnsavedChanges && !isDuplicating && !deletion.isDeleting}
                canDuplicate={customerRecordId != null && !isLoading && !isSaving && !deletion.isDeleting}
                canDelete={deletion.canDelete}
                isSaving={isSaving}
                isDuplicating={isDuplicating}
                onSave={() => void saveCustomer()}
                onRevert={() => setConfirmingRevert(true)}
                onDuplicate={duplicateCustomer}
                onDelete={deletion.requestDelete}
            />
            <AlertDialog open={deletion.dialogOpen} onOpenChange={deletion.onDialogOpenChange}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Delete customer {routeCustomerId}?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This permanently deletes the saved customer.
                            {hasUnsavedChanges && ' Your unsaved changes will also be lost.'}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={deletion.isDeleting}>Cancel</AlertDialogCancel>
                        <Button type="button" variant="destructive" disabled={!deletion.canDelete}
                            onClick={() => { void deletion.confirmDelete() }}>
                            {deletion.isDeleting ? 'Deleting…' : 'Delete customer'}
                        </Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            <DuplicateIdentifierAlert open={duplicateIdWarning}
                recordName="customer" identifierLabel="Customer ID"
                identifier={draft.customerId.trim()} onOpenChange={setDuplicateIdWarning} />
            <UnsavedCustomerAlert
                open={blocker.state === 'blocked'}
                onOpenChange={(open) => { if (!open && blocker.state === 'blocked') blocker.reset() }}
                onDiscard={() => {
                    if (blocker.state !== 'blocked') return
                    allowNextNavigationRef.current = true
                    setCleanDraft(JSON.stringify(draft))
                    blocker.proceed()
                }}
            />
            <UnsavedCustomerAlert open={confirmingRevert} onOpenChange={setConfirmingRevert} onDiscard={performRevert} actionLabel="Discard and revert" />
            <UnsavedCustomerAlert
                open={confirmingDuplicate}
                onOpenChange={setConfirmingDuplicate}
                onDiscard={() => { void performDuplicate() }}
                title="Duplicate with unsaved changes?"
                description="Your changes have not been saved to the original customer. The new duplicate will be created from the values currently shown."
                actionLabel="Duplicate anyway"
                actionVariant="default"
            />
            <div className="grid items-start gap-6 lg:grid-cols-2">
                <div className="space-y-6">
                    <Card>
                        <CardHeader><CardTitle>Customer details</CardTitle></CardHeader>
                        <CardContent>
                            <FieldGroup>
                                <Field><FieldLabel htmlFor="customer-code">Customer ID</FieldLabel><Input id="customer-code" maxLength={10} required value={draft.customerId} onChange={(event) => setField('customerId', event.target.value)} /></Field>
                                <Field><FieldLabel htmlFor="customer-name">Name</FieldLabel><Input id="customer-name" maxLength={52} required value={draft.name} onChange={(event) => setField('name', event.target.value)} /></Field>
                                <div className="grid grid-cols-2 gap-4">
                                    <Field data-invalid={invalidTaxNumber}>
                                        <FieldLabel htmlFor="customer-tax-number">VAT number</FieldLabel>
                                        <Input
                                            id="customer-tax-number"
                                            value={draft.taxNumber}
                                            onChange={(event) => setField('taxNumber', event.target.value)}
                                            aria-invalid={invalidTaxNumber}
                                            aria-describedby={invalidTaxNumber ? 'customer-tax-number-error' : undefined}
                                        />
                                        {invalidTaxNumber && (
                                            <FieldError id="customer-tax-number-error">
                                                {taxNumber ? 'Use up to 20 uppercase letters and digits with no spaces.' : 'VAT number is required.'}
                                            </FieldError>
                                        )}
                                    </Field>
                                    <Field><FieldLabel htmlFor="customer-registration-number">Registration number</FieldLabel><Input id="customer-registration-number" maxLength={10} value={draft.registrationNumber} onChange={(event) => setField('registrationNumber', event.target.value)} /></Field>
                                </div>
                                <div className="grid grid-cols-2 gap-4">
                                    <Field><FieldLabel htmlFor="customer-payment-term">Payment term (days)</FieldLabel><NumberInput id="customer-payment-term" min="0" max="32767" step="1" value={draft.paymentTerm} onChange={(event) => setField('paymentTerm', event.target.value)} /></Field>
                                    <Field><FieldLabel htmlFor="customer-discount">Discount (%)</FieldLabel><NumberInput id="customer-discount" min="0" max="100" step="0.01" value={draft.discount} onChange={(event) => setField('discount', event.target.value)} /></Field>
                                </div>
                            </FieldGroup>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader><CardTitle>Contact</CardTitle></CardHeader>
                        <CardContent>
                            <FieldGroup>
                                <Field><FieldLabel htmlFor="customer-contact">Contact</FieldLabel><Input id="customer-contact" maxLength={60} value={draft.contact} onChange={(event) => setField('contact', event.target.value)} /></Field>
                                <Field><FieldLabel htmlFor="customer-email">Email</FieldLabel><Input id="customer-email" type="email" maxLength={50} value={draft.email} onChange={(event) => setField('email', event.target.value)} /></Field>
                                <Field><FieldLabel htmlFor="customer-phone">Phone</FieldLabel><Input id="customer-phone" maxLength={60} value={draft.phone} onChange={(event) => setField('phone', event.target.value)} /></Field>
                            </FieldGroup>
                        </CardContent>
                    </Card>
                </div>
                <div className="space-y-6">
                    <Card>
                        <CardHeader><CardTitle>Address</CardTitle></CardHeader>
                        <CardContent>
                            <FieldGroup>
                                <Field><FieldLabel htmlFor="customer-address">Address</FieldLabel><Input id="customer-address" maxLength={32} value={draft.address} onChange={(event) => setField('address', event.target.value)} /></Field>
                                <div className="grid grid-cols-2 gap-4">
                                    <Field><FieldLabel htmlFor="customer-postal-code">Postal code</FieldLabel><Input id="customer-postal-code" maxLength={10} value={draft.postalCode} onChange={(event) => setField('postalCode', event.target.value)} /></Field>
                                    <Field><FieldLabel htmlFor="customer-city">City</FieldLabel><Input id="customer-city" maxLength={50} value={draft.city} onChange={(event) => setField('city', event.target.value)} /></Field>
                                </div>
                                <CountryComboboxField id="customer-country" label="Country" value={draft.country} onChange={(value) => setField('country', value)} />
                            </FieldGroup>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader><CardTitle>Bank</CardTitle></CardHeader>
                        <CardContent>
                            <FieldGroup>
                                <Field><FieldLabel htmlFor="customer-iban">IBAN</FieldLabel><Input id="customer-iban" maxLength={60} value={draft.iban} onChange={(event) => setField('iban', event.target.value)} /></Field>
                                <Field><FieldLabel htmlFor="customer-bic">BIC</FieldLabel><Input id="customer-bic" maxLength={60} value={draft.bic} onChange={(event) => setField('bic', event.target.value)} /></Field>
                            </FieldGroup>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </div>
    )
}

export default CustomerPage
