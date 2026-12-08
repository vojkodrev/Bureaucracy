import { useState } from 'react'
import { getSelectedBusinessYear } from '@/lib/business-year'
import { invoicePdfUrl } from '../invoice-api'
import { openAuthenticatedUrl } from '@/lib/auth'

type Options = {
    invoiceNumber: string
    canPrint: boolean
    canSave: boolean
}

export function useInvoicePrint({ invoiceNumber, canPrint, canSave }: Options) {
    const [printError, setPrintError] = useState<string | null>(null)
    const [confirmingPrint, setConfirmingPrint] = useState(false)

    const printInvoice = async () => {
        if (!canPrint) {
            if (canSave) setConfirmingPrint(true)
            return
        }
        try {
            await openAuthenticatedUrl(invoicePdfUrl(invoiceNumber.trim(), getSelectedBusinessYear()))
            setPrintError(null)
        } catch (error) {
            setPrintError(error instanceof Error ? error.message : 'Could not open the invoice PDF.')
        }
    }

    return {
        printInvoice, printError, setPrintError,
        confirmingPrint, setConfirmingPrint,
    }
}
