import { useState } from 'react'
import type { NavigateFunction } from 'react-router-dom'
import { toast } from '@/lib/toast'
import { deleteDeliveryNote } from '@/pages/delivery-note-search/delivery-note-search-api'

type Options = {
    routeNumber?: string
    deliveryNoteId: number | null
    businessYearCode: string | null
    isLoading: boolean
    loadError: string | null
    isSaving: boolean
    isDuplicating: boolean
    allowNavigation: () => void
    navigate: NavigateFunction
}

export function useDeliveryNoteDelete({
    routeNumber, deliveryNoteId, businessYearCode, isLoading, loadError,
    isSaving, isDuplicating, allowNavigation, navigate,
}: Options) {
    const [confirmationKey, setConfirmationKey] = useState<string | null>(null)
    const [isDeleting, setIsDeleting] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const noteKey = routeNumber && deliveryNoteId != null && businessYearCode
        ? `${businessYearCode}:${deliveryNoteId}:${routeNumber}`
        : null
    const dialogOpen = noteKey !== null && confirmationKey === noteKey
    const canDelete = noteKey !== null && !isLoading && !loadError && !isSaving && !isDuplicating && !isDeleting

    function requestDelete() {
        if (!canDelete) return
        setError(null)
        setConfirmationKey(noteKey)
    }

    function onDialogOpenChange(open: boolean) {
        if (!open && !isDeleting) setConfirmationKey(null)
    }

    async function confirmDelete() {
        if (!canDelete || !dialogOpen || deliveryNoteId == null || !businessYearCode) return

        setIsDeleting(true)
        setError(null)
        try {
            await deleteDeliveryNote(businessYearCode, deliveryNoteId)
            toast.add({
                title: 'Delivery note deleted',
                description: `Delivery note ${routeNumber} was deleted successfully.`,
                type: 'success',
            })
            allowNavigation()
            void navigate('/delivery-notes/search', { replace: true })
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Deleting delivery note failed')
        } finally {
            setConfirmationKey(null)
            setIsDeleting(false)
        }
    }

    return { canDelete, dialogOpen, isDeleting, error, requestDelete, onDialogOpenChange, confirmDelete }
}
