import { useEffect, useRef, useState } from 'react'
import type { NavigateFunction } from 'react-router-dom'
import {
    findConversionMatch, resolveDocumentTarget, selectDocumentTarget, type DocumentTarget,
} from '@/lib/document-target'
import { getSelectedBusinessYear } from '@/lib/business-year'
import { fetchBusinessYearCode } from '@/lib/business-year-api'
import {
    deliveryNoteNumberFromInvoiceReference,
    findExistingDeliveryNote,
    invoiceForDeliveryNote,
} from '../invoice-delivery-note-conversion'
import type { InvoiceDraft } from './useInvoiceDraft'

type Options = {
    draft: InvoiceDraft
    businessYear: number | null
    navigate: NavigateFunction
    allowNavigation: () => void
}

export function useInvoiceDeliveryNoteConversion({ draft, businessYear, navigate, allowNavigation }: Options) {
    const [error, setError] = useState<string | null>(null)
    const [match, setMatch] = useState<{
        draft: InvoiceDraft
        number: string
        target: DocumentTarget
    } | null>(null)
    const currentMatch = match?.draft === draft ? match : null
    const pendingLookup = useRef<object | null>(null)

    useEffect(() => () => { pendingLookup.current = null }, [draft, businessYear])

    const convert = (target: DocumentTarget, deliveryNoteNumber: string, date = target.date) => {
        try {
            const invoiceConversion = invoiceForDeliveryNote(draft, deliveryNoteNumber, date)
            setError(null)
            selectDocumentTarget(target)
            allowNavigation()
            navigate('/delivery-note', { state: { invoiceConversion } })
        } catch (conversionError: unknown) {
            setError(conversionError instanceof Error
                ? conversionError.message : 'Preparing the delivery note draft failed')
        }
    }

    const convertToDeliveryNote = async () => {
        if (pendingLookup.current || currentMatch) return
        const lookup = {}
        pendingLookup.current = lookup
        setError(null)
        try {
            const selectedCode = getSelectedBusinessYear()
            const serviceYear = draft.serviceDate?.getFullYear()
            const target = await resolveDocumentTarget(draft.invoiceDate, businessYear)
            if (pendingLookup.current !== lookup) return
            const referenceYearCode = serviceYear === undefined
                ? selectedCode
                : serviceYear === target.year
                    ? target.code
                    : await fetchBusinessYearCode(serviceYear, selectedCode, target.isFallback ? target.code : undefined)
            if (pendingLookup.current !== lookup) return
            const existingNumber = await findConversionMatch(
                findExistingDeliveryNote, draft.deliveryNoteNumber, referenceYearCode, target.code,
                () => pendingLookup.current === lookup,
            )
            if (pendingLookup.current !== lookup) return
            if (existingNumber) {
                setMatch({ draft, number: existingNumber, target })
                return
            }
            const deliveryNoteNumber = selectedCode === target.code
                ? deliveryNoteNumberFromInvoiceReference(draft.deliveryNoteNumber, draft.invoiceNumber)
                : ''
            const date = target.isFallback && serviceYear !== target.year ? target.date : draft.serviceDate
            convert(target, deliveryNoteNumber, date)
        } catch (lookupError: unknown) {
            if (pendingLookup.current !== lookup) return
            setError(lookupError instanceof Error
                ? lookupError.message : 'Checking for an existing delivery note failed')
        } finally {
            if (pendingLookup.current === lookup) pendingLookup.current = null
        }
    }

    return {
        convertToDeliveryNote,
        convertAnyway: () => {
            if (currentMatch) convert(currentMatch.target, '')
        },
        existingNumber: currentMatch?.number ?? null,
        dismissConfirmation: () => setMatch(null),
        error,
    }
}
