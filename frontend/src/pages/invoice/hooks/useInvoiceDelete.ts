import { useState } from 'react'
import type { NavigateFunction } from 'react-router-dom'
import { toast } from '@/lib/toast'
import { postDeleteInvoice } from '../invoice-api'

type Options = {
    routeInvoiceNumber?: string
    invoiceId: number | null
    invoiceBusinessYear: string | null
    isLoading: boolean
    loadError: string | null
    isTaxConfirmed: boolean
    isSaving: boolean
    isDuplicating: boolean
    isTaxConfirming: boolean
    allowNavigation: () => void
    navigate: NavigateFunction
}

export function useInvoiceDelete({
    routeInvoiceNumber, invoiceId, invoiceBusinessYear, isLoading, loadError, isTaxConfirmed,
    isSaving, isDuplicating, isTaxConfirming, allowNavigation, navigate,
}: Options) {
    const [dialogOpen, setDialogOpen] = useState(false)
    const [isDeleting, setIsDeleting] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const canDelete = routeInvoiceNumber != null && invoiceId != null && invoiceBusinessYear != null &&
        !isLoading && !loadError && !isTaxConfirmed && !isSaving && !isDuplicating && !isTaxConfirming && !isDeleting

    function requestDelete() {
        if (!canDelete) return
        setError(null)
        setDialogOpen(true)
    }

    function onDialogOpenChange(open: boolean) {
        if (!isDeleting) setDialogOpen(open)
    }

    async function confirmDelete() {
        if (!canDelete || !invoiceBusinessYear || invoiceId == null) return

        setIsDeleting(true)
        setError(null)
        try {
            await postDeleteInvoice(invoiceBusinessYear, invoiceId)
            toast.add({
                title: 'Invoice deleted',
                description: `Invoice ${routeInvoiceNumber} was deleted successfully.`,
                type: 'success',
            })
            allowNavigation()
            void navigate('/invoices/search', { replace: true })
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Deleting invoice failed')
        } finally {
            setDialogOpen(false)
            setIsDeleting(false)
        }
    }

    return { canDelete, dialogOpen, isDeleting, error, requestDelete, onDialogOpenChange, confirmDelete }
}
