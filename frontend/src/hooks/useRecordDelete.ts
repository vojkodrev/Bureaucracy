import { useState } from 'react'
import type { NavigateFunction } from 'react-router-dom'
import { toast } from '@/lib/toast'

type Options = {
    recordCode?: string
    recordId: number | null
    recordName: string
    searchPath: string
    deleteRecord: (id: number) => Promise<void>
    disabled: boolean
    allowNavigation: () => void
    navigate: NavigateFunction
}

export function useRecordDelete({
    recordCode, recordId, recordName, searchPath, deleteRecord, disabled, allowNavigation, navigate,
}: Options) {
    const [confirmationKey, setConfirmationKey] = useState<string | null>(null)
    const [isDeleting, setIsDeleting] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const recordKey = recordCode && recordId != null ? `${recordId}:${recordCode}` : null
    const dialogOpen = recordKey !== null && confirmationKey === recordKey
    const canDelete = recordKey !== null && !disabled && !isDeleting

    function requestDelete() {
        if (!canDelete) return
        setError(null)
        setConfirmationKey(recordKey)
    }

    function onDialogOpenChange(open: boolean) {
        if (!open && !isDeleting) setConfirmationKey(null)
    }

    async function confirmDelete() {
        if (!dialogOpen || !canDelete || recordId == null) return

        setIsDeleting(true)
        setError(null)
        try {
            await deleteRecord(recordId)
            toast.add({
                title: `${recordName} deleted`,
                description: `${recordName} ${recordCode} was deleted successfully.`,
                type: 'success',
            })
            allowNavigation()
            void navigate(searchPath, { replace: true })
        } catch (requestError: unknown) {
            setError(requestError instanceof Error ? requestError.message : `Deleting ${recordName.toLowerCase()} failed`)
        } finally {
            setConfirmationKey(null)
            setIsDeleting(false)
        }
    }

    return { canDelete, dialogOpen, isDeleting, error, requestDelete, onDialogOpenChange, confirmDelete }
}
