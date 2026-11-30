import { useState, type Dispatch, type SetStateAction } from 'react'
import { fetchNextInvoiceNumber } from '../invoice-api'
import type { InvoiceDraft } from './useInvoiceDraft'
import type { InvoiceRequestErrors } from './useInvoiceLoader'

type Options = {
    invoiceNumber: string
    businessYear?: string
    disabled: boolean
    setDraft: Dispatch<SetStateAction<InvoiceDraft>>
    setRequestErrors: Dispatch<SetStateAction<InvoiceRequestErrors>>
}

export function useInvoiceNumberRefresh({
    invoiceNumber, businessYear, disabled, setDraft, setRequestErrors,
}: Options) {
    const [isRefreshing, setIsRefreshing] = useState(false)
    const canRefresh = !disabled && !isRefreshing

    const refresh = async () => {
        if (!canRefresh) return
        setIsRefreshing(true)
        setRequestErrors((current) => ({ ...current, nextInvoiceNumber: undefined }))
        try {
            const number = await fetchNextInvoiceNumber(undefined, businessYear)
            setDraft((current) => current.invoiceNumber === invoiceNumber
                ? { ...current, invoiceNumber: number }
                : current)
        } catch (error) {
            setRequestErrors((current) => ({
                ...current,
                nextInvoiceNumber: error instanceof Error
                    ? error.message
                    : 'Loading next invoice number failed',
            }))
        } finally {
            setIsRefreshing(false)
        }
    }

    return { refresh, canRefresh, isRefreshing }
}
