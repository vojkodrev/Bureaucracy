import { useEffect, useRef, useState } from 'react'
import type { NavigateFunction } from 'react-router-dom'
import {
    findConversionMatch, resolveDocumentTarget, selectDocumentTarget, type DocumentTarget,
} from '@/lib/document-target'
import { getSelectedBusinessYear } from '@/lib/business-year'
import {
    deliveryNoteForInvoice, findExistingInvoice, invoiceNumberFromDeliveryNote,
} from '../delivery-note-invoice-conversion'
import type { DeliveryNoteDraft } from './useDeliveryNoteDraft'

type Options = {
    draft: DeliveryNoteDraft
    businessYear: number | null
    navigate: NavigateFunction
    allowNavigation: () => void
}

export function useDeliveryNoteInvoiceConversion({
    draft, businessYear, navigate, allowNavigation,
}: Options) {
    const [error, setError] = useState<string | null>(null)
    const [match, setMatch] = useState<{
        draft: DeliveryNoteDraft
        number: string
        target: DocumentTarget
    } | null>(null)
    const currentMatch = match?.draft === draft ? match : null
    const pendingLookup = useRef<object | null>(null)

    useEffect(() => () => { pendingLookup.current = null }, [draft, businessYear])

    const convert = (target: DocumentTarget, invoiceNumber: string) => {
        try {
            const deliveryNoteConversion = deliveryNoteForInvoice(draft, businessYear, invoiceNumber, target.date)
            setError(null)
            selectDocumentTarget(target)
            allowNavigation()
            navigate('/invoice', { state: { deliveryNoteConversion } })
        } catch (conversionError: unknown) {
            setError(conversionError instanceof Error
                ? conversionError.message : 'Preparing the invoice draft failed')
        }
    }

    const convertToInvoice = async () => {
        if (pendingLookup.current || currentMatch) return
        const lookup = {}
        pendingLookup.current = lookup
        setError(null)
        try {
            if (businessYear == null) throw new Error('The delivery note business year is not available')
            const sourceYearCode = getSelectedBusinessYear()
            const target = await resolveDocumentTarget(draft.issueDate, businessYear)
            if (pendingLookup.current !== lookup) return
            const existingNumber = await findConversionMatch(
                findExistingInvoice, draft.deliveryNoteNumber, sourceYearCode, target.code,
                () => pendingLookup.current === lookup,
            )
            if (pendingLookup.current !== lookup) return
            if (existingNumber) {
                setMatch({ draft, number: existingNumber, target })
                return
            }
            convert(target, invoiceNumberFromDeliveryNote(draft.deliveryNoteNumber))
        } catch (lookupError: unknown) {
            if (pendingLookup.current !== lookup) return
            setError(lookupError instanceof Error
                ? lookupError.message : 'Checking for an existing invoice failed')
        } finally {
            if (pendingLookup.current === lookup) pendingLookup.current = null
        }
    }

    return {
        convertToInvoice,
        convertAnyway: () => {
            if (currentMatch) convert(currentMatch.target, '')
        },
        existingNumber: currentMatch?.number ?? null,
        dismissConfirmation: () => setMatch(null),
        error,
    }
}
