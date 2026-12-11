import { useState } from 'react'
import { toast } from '@/lib/toast'
import { customerDraft, type CustomerDraft } from '../customer-draft'

type Options = {
    routeCustomerId?: string
    clearSaveError: () => void
    clearDuplicateError: () => void
    reload: () => void
    replaceCleanDraft: (draft: CustomerDraft) => void
}

export function useCustomerRevert({
    routeCustomerId, clearSaveError, clearDuplicateError, reload, replaceCleanDraft,
}: Options) {
    const [confirmingRevert, setConfirmingRevert] = useState(false)

    function performRevert() {
        setConfirmingRevert(false)
        clearSaveError()
        clearDuplicateError()
        if (routeCustomerId) {
            reload()
        } else {
            replaceCleanDraft(customerDraft())
        }
        toast.add({
            title: 'Customer reverted',
            description: routeCustomerId
                ? `${routeCustomerId} was restored to its last saved version.`
                : 'The new customer form was cleared.',
            type: 'success',
        })
    }

    return { confirmingRevert, setConfirmingRevert, performRevert }
}
