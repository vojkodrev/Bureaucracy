import { useState, type Dispatch, type SetStateAction } from 'react'
import type { NavigateFunction } from 'react-router-dom'
import { getSelectedBusinessYear } from '@/lib/business-year'
import { toast } from '@/lib/toast'
import { fetchNextCustomerId } from '../customer-api'
import type { CustomerDraft } from '../customer-draft'

type Options = {
    hasSavedCustomer: boolean
    hasUnsavedChanges: boolean
    navigate: NavigateFunction
    clearRecord: () => void
    setDraft: Dispatch<SetStateAction<CustomerDraft>>
    preserveDuplicateDraft: () => void
    allowNavigation: () => void
}

export function useCustomerDuplicate({
    hasSavedCustomer, hasUnsavedChanges, navigate, clearRecord, setDraft, preserveDuplicateDraft, allowNavigation,
}: Options) {
    const [isDuplicating, setIsDuplicating] = useState(false)
    const [confirmingDuplicate, setConfirmingDuplicate] = useState(false)
    const [error, setError] = useState<string | null>(null)

    async function performDuplicate() {
        if (!hasSavedCustomer || isDuplicating) return
        setConfirmingDuplicate(false)
        setIsDuplicating(true)
        setError(null)
        try {
            const nextCustomerId = await fetchNextCustomerId(getSelectedBusinessYear())
            clearRecord()
            setDraft((current) => ({ ...current, customerId: nextCustomerId }))
            preserveDuplicateDraft()
            allowNavigation()
            void navigate('/customer')
            toast.add({
                title: 'Customer duplicated',
                description: `Customer ID ${nextCustomerId} has been assigned to the new unsaved copy. ` +
                    'You can review and edit it before saving.',
                type: 'info',
            })
        } catch (requestError: unknown) {
            setError(requestError instanceof Error ? requestError.message : 'Duplicating customer failed')
        } finally {
            setIsDuplicating(false)
        }
    }

    function requestDuplicate() {
        if (!hasSavedCustomer || isDuplicating) return
        if (hasUnsavedChanges) {
            setConfirmingDuplicate(true)
            return
        }
        void performDuplicate()
    }

    return {
        isDuplicating, confirmingDuplicate, setConfirmingDuplicate,
        requestDuplicate, performDuplicate, error, clearError: () => setError(null),
    }
}
