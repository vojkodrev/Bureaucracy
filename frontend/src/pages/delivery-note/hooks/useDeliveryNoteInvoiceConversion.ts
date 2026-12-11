import { useEffect, useRef, useState } from 'react'
import type { NavigateFunction } from 'react-router-dom'
import { getSelectedBusinessYear, setSelectedBusinessYear } from '@/lib/business-year'
import { fetchCurrentBusinessYear } from '@/lib/business-year-api'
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
        businessYearCode: string
    } | null>(null)
    const currentMatch = match?.draft === draft ? match : null
    const pendingLookup = useRef<object | null>(null)

    useEffect(() => () => { pendingLookup.current = null }, [draft, businessYear])

    const convert = (businessYearCode: string, invoiceNumber: string) => {
        try {
            const deliveryNoteConversion = deliveryNoteForInvoice(draft, businessYear, invoiceNumber)
            setError(null)
            if (businessYearCode !== getSelectedBusinessYear()) {
                setSelectedBusinessYear(businessYearCode)
            }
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
            const currentYear = await fetchCurrentBusinessYear()
            if (pendingLookup.current !== lookup) return
            const number = await findExistingInvoice(draft.deliveryNoteNumber, sourceYearCode)
            if (pendingLookup.current !== lookup) return
            const existingNumber = number ?? (sourceYearCode === currentYear.code
                ? null
                : await findExistingInvoice(draft.deliveryNoteNumber, currentYear.code))
            if (pendingLookup.current !== lookup) return
            if (existingNumber) {
                setMatch({ draft, number: existingNumber, businessYearCode: currentYear.code })
                return
            }
            convert(currentYear.code, invoiceNumberFromDeliveryNote(draft.deliveryNoteNumber))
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
            if (currentMatch) convert(currentMatch.businessYearCode, '')
        },
        existingNumber: currentMatch?.number ?? null,
        dismissConfirmation: () => setMatch(null),
        error,
    }
}
