import { useState } from 'react'
import type { NavigateFunction } from 'react-router-dom'
import { getSelectedBusinessYear } from '@/lib/business-year'
import { toast } from '@/lib/toast'
import { fetchCustomer, postSaveCustomer } from '../customer-api'
import { customerDraft, type CustomerDraft } from '../customer-draft'
import type { CustomerRecord } from './useCustomerLoader'

type Options = {
    routeCustomerId?: string
    record: CustomerRecord | null
    draft: CustomerDraft
    disabled: boolean
    navigate: NavigateFunction
    replaceCleanDraft: (draft: CustomerDraft) => void
    setRecord: (record: CustomerRecord) => void
    clearDuplicateError: () => void
    allowNavigation: () => void
    reload: () => void
}

function isOptionalNumberInRange(value: string, maximum: number, integer = false) {
    if (!value.trim()) return true
    const number = Number(value)
    return Number.isFinite(number) && number >= 0 && number <= maximum && (!integer || Number.isInteger(number))
}

export function useCustomerSave({
    routeCustomerId, record, draft, disabled, navigate, replaceCleanDraft,
    setRecord, clearDuplicateError, allowNavigation, reload,
}: Options) {
    const [isSaving, setIsSaving] = useState(false)
    const [failure, setFailure] = useState<{ routeCustomerId?: string; message: string } | null>(null)
    const [duplicateIdWarning, setDuplicateIdWarning] = useState(false)
    const customerId = draft.customerId.trim()
    const canSave = !disabled && !isSaving && Boolean(customerId && draft.name.trim()) &&
        isOptionalNumberInRange(draft.paymentTerm, 32767, true) && isOptionalNumberInRange(draft.discount, 100)

    if (failure && failure.routeCustomerId !== routeCustomerId) {
        setFailure(null)
    }

    const clearError = () => setFailure(null)

    async function saveCustomer() {
        if (!canSave) return
        const businessYear = getSelectedBusinessYear()
        setIsSaving(true)
        clearError()
        clearDuplicateError()
        try {
            if (!record && await fetchCustomer(businessYear, customerId)) {
                setDuplicateIdWarning(true)
                return
            }

            const savedCustomer = await postSaveCustomer(businessYear, record?.id ?? null, draft)
            setRecord({ id: savedCustomer.id, businessYear })
            replaceCleanDraft(customerDraft(savedCustomer))
            toast.add({
                title: 'Customer saved',
                description: `${savedCustomer.customerId} was ${record ? 'updated' : 'created'} successfully.`,
                type: 'success',
            })
            if (routeCustomerId === savedCustomer.customerId) {
                reload()
            } else {
                allowNavigation()
                void navigate(`/customer/${encodeURIComponent(savedCustomer.customerId ?? '')}`)
            }
        } catch (requestError: unknown) {
            setFailure({
                routeCustomerId,
                message: requestError instanceof Error ? requestError.message : 'Saving customer failed',
            })
        } finally {
            setIsSaving(false)
        }
    }

    return { canSave, isSaving, saveCustomer, error: failure?.message, clearError, duplicateIdWarning, setDuplicateIdWarning }
}
