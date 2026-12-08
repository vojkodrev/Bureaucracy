import { useState } from 'react'
import type { NavigateFunction } from 'react-router-dom'
import { toast } from '@/lib/toast'
import { postDeleteProduct } from '../product-api'

type Options = {
    routeProductCode?: string
    productId: number | null
    productBusinessYear?: string
    disabled: boolean
    allowNavigation: () => void
    navigate: NavigateFunction
}

export function useProductDelete({
    routeProductCode, productId, productBusinessYear, disabled, allowNavigation, navigate,
}: Options) {
    const [confirmationKey, setConfirmationKey] = useState<string | null>(null)
    const [isDeleting, setIsDeleting] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const productKey = routeProductCode && productId != null && productBusinessYear
        ? JSON.stringify([productBusinessYear, productId, routeProductCode])
        : null
    const dialogOpen = productKey !== null && confirmationKey === productKey
    const canDelete = productKey !== null && !disabled && !isDeleting

    function requestDelete() {
        if (!canDelete) return
        setError(null)
        setConfirmationKey(productKey)
    }

    function onDialogOpenChange(open: boolean) {
        if (!open && !isDeleting) setConfirmationKey(null)
    }

    async function confirmDelete() {
        if (!dialogOpen || !canDelete || !productBusinessYear || productId == null) return

        setIsDeleting(true)
        setError(null)
        try {
            await postDeleteProduct(productBusinessYear, productId)
            toast.add({
                title: 'Product deleted',
                description: `Product ${routeProductCode} was deleted successfully.`,
                type: 'success',
            })
            allowNavigation()
            void navigate('/products/search', { replace: true })
        } catch (requestError: unknown) {
            setError(requestError instanceof Error ? requestError.message : 'Deleting product failed')
        } finally {
            setConfirmationKey(null)
            setIsDeleting(false)
        }
    }

    return { canDelete, dialogOpen, isDeleting, error, requestDelete, onDialogOpenChange, confirmDelete }
}
