import { useState } from 'react'
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts'
import { openAuthenticatedUrl } from '@/lib/auth'
import { purchasePredictionReportPdfUrl } from '../purchase-prediction-search-api'
import type { PurchasePredictionSearchCriteria } from '../types'

type Options = {
    search: PurchasePredictionSearchCriteria
    hasResults: boolean
    isLoading: boolean
    hasError: boolean
}

export function usePurchasePredictionSearchPrint({
    search,
    hasResults,
    isLoading,
    hasError,
}: Options) {
    const [printError, setPrintError] = useState<string | null>(null)
    const canPrint = !isLoading && !hasError && hasResults

    const printReport = async () => {
        if (!canPrint) return
        try {
            await openAuthenticatedUrl(purchasePredictionReportPdfUrl(search))
            setPrintError(null)
        } catch (error) {
            setPrintError(error instanceof Error
                ? error.message
                : 'Could not open the purchase prediction report PDF.')
        }
    }
    useKeyboardShortcuts({ onPrint: printReport })

    return { canPrint, printReport, printError }
}
