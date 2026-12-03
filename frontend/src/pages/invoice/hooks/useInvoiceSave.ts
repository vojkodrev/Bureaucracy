import { useState } from 'react'
import type { NavigateFunction } from 'react-router-dom'
import { getSelectedBusinessYear } from '@/lib/business-year'
import { dateForApi, dateTimeForApi } from '@/lib/dates'
import { emptyToNull } from '@/lib/form-input'
import { nextPaddedNumber, numberOrNull, roundCurrency } from '@/lib/numbers'
import { postalCodeAndCity } from '@/lib/postal-address'
import { toast } from '@/lib/toast'
import type { InvoiceNumberWarning } from '../InvoiceNumberAlert'
import { fetchInvoiceExists, fetchLatestInvoiceNumber, postSaveInvoice, postSaveInvoiceClosingText } from '../invoice-api'
import type { InvoiceDraft } from './useInvoiceDraft'

type Options = {
    invoiceId: number | null
    invoiceBusinessYear: string | null
    draft: InvoiceDraft
    routeInvoiceNumber?: string
    isLoading: boolean
    isTaxConfirming: boolean
    loadError: string | null
    navigate: NavigateFunction
    markClean: (draft: InvoiceDraft) => void
    markClosingTextClean: (closingText: string) => void
    allowNavigation: () => void
    reloadAfterSave: () => void
}

export function useInvoiceSave({
    invoiceId, invoiceBusinessYear, draft, routeInvoiceNumber, isLoading, isTaxConfirming, loadError, navigate, markClean,
    markClosingTextClean, allowNavigation, reloadAfterSave,
}: Options) {
    const [isSaving, setIsSaving] = useState(false)
    const [saveError, setSaveError] = useState<string | null>(null)
    const [invoiceNumberWarning, setInvoiceNumberWarning] = useState<InvoiceNumberWarning | null>(null)
    const canSave = Boolean(draft.invoiceNumber.trim()) && !isLoading && !isTaxConfirming && !loadError &&
        (!routeInvoiceNumber || invoiceId != null || draft.invoiceNumber !== routeInvoiceNumber)
    const canSaveClosingText = invoiceId != null && invoiceBusinessYear != null &&
        !isLoading && !isTaxConfirming && !loadError

    const requestSaveClosingText = async () => {
        if (!canSaveClosingText || isSaving) return
        setIsSaving(true)
        setSaveError(null)
        try {
            await postSaveInvoiceClosingText(invoiceBusinessYear, invoiceId, emptyToNull(draft.closingText))
            markClosingTextClean(draft.closingText)
            toast.add({ title: 'Invoice closing text saved', type: 'success' })
        } catch (error: unknown) {
            setSaveError(error instanceof Error ? error.message : 'Saving invoice closing text failed')
        } finally {
            setIsSaving(false)
        }
    }

    const performSave = async () => {
        const isCreating = invoiceId == null
        try {
            const result = await postSaveInvoice({
                businessYear: getSelectedBusinessYear(),
                invoice: {
                    id: invoiceId, invoiceNumber: draft.invoiceNumber.trim(),
                    issueDate: dateTimeForApi(draft.invoiceDate), serviceDate: dateForApi(draft.serviceDate),
                    dueDate: dateForApi(draft.dueDate), paymentDate: dateForApi(draft.paymentDate),
                    customerCode: emptyToNull(draft.customerId), customerName: emptyToNull(draft.customerName),
                    customerAddress: emptyToNull(draft.customerAddress),
                    customerCity: emptyToNull(postalCodeAndCity(
                        draft.customerPostalCode, draft.customerCity,
                    )),
                    paidAmount: numberOrNull(draft.paidAmount),
                    purchaseOrderNumber: emptyToNull(draft.purchaseOrderNumber),
                    deliveryNoteNumber: emptyToNull(draft.deliveryNoteNumber),
                    introductoryText: emptyToNull(draft.introductoryText),
                    closingText: emptyToNull(draft.closingText),
                    items: draft.invoiceItems.map((item, index) => ({
                        id: item.id > 0 ? item.id : null, sequence: index + 1,
                        productCode: item.productCode?.trim() ?? '',
                        taxCode: item.taxCode?.trim() ?? '', quantity: item.quantity,
                        discount: item.discount,
                        // RacuniSpecifikacija stores the amount before discount. Keeping the
                        // original amount is essential for reconstructing the unit price when
                        // the discount is 100%.
                        netAmount: item.unitPrice == null || item.quantity == null
                            ? null : roundCurrency(item.unitPrice * item.quantity),
                        grossAmount: item.grossAmount == null
                            ? null : roundCurrency(item.grossAmount),
                    })),
                },
            })
            const savedInvoice = result.data?.saveInvoice
            if (!savedInvoice) throw new Error('Saving invoice returned no invoice')
            toast.add({
                title: 'Invoice saved',
                description: `Invoice ${savedInvoice.invoiceNumber} was ${isCreating ? 'created' : 'updated'} successfully.`,
                type: 'success',
            })
            markClean(draft)
            if (routeInvoiceNumber === savedInvoice.invoiceNumber) reloadAfterSave()
            else {
                allowNavigation()
                navigate(`/invoice/${encodeURIComponent(savedInvoice.invoiceNumber)}`)
            }
            return true
        } catch (error: unknown) {
            setSaveError(error instanceof Error ? error.message : 'Saving invoice failed')
            return false
        }
    }

    const requestSave = async () => {
        if (!canSave || isSaving) return false
        setIsSaving(true)
        setSaveError(null)
        try {
            const number = draft.invoiceNumber.trim()
            if (invoiceId == null && await fetchInvoiceExists(number)) {
                setInvoiceNumberWarning({ kind: 'duplicate' })
                return false
            }
            const latest = await fetchLatestInvoiceNumber()
            if (number !== latest && number !== nextPaddedNumber(latest, 5)) {
                const numberValue = Number.parseInt(number, 10)
                const nextValue = Number.parseInt(nextPaddedNumber(latest, 5), 10)
                setInvoiceNumberWarning({
                    kind: numberValue > nextValue ? 'skipped' : 'historical',
                    latestInvoiceNumber: latest,
                })
                return false
            }
            return await performSave()
        } catch (error: unknown) {
            setSaveError(error instanceof Error ? error.message : 'Checking latest invoice failed')
            return false
        } finally {
            setIsSaving(false)
        }
    }

    const confirmSave = async () => {
        if (!canSave || isSaving) return false
        setInvoiceNumberWarning(null)
        setIsSaving(true)
        setSaveError(null)
        try { return await performSave() }
        finally { setIsSaving(false) }
    }

    return {
        canSave, requestSave, confirmSave, canSaveClosingText, requestSaveClosingText,
        isSaving, saveError, setSaveError,
        invoiceNumberWarning, setInvoiceNumberWarning,
    }
}
