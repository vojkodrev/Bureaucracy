import { useState } from 'react'
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts'
import { openAuthenticatedUrl } from '@/lib/auth'
import { bankStatementReportPdfUrl } from '../bank-statement-search-api'
import type { BankStatementSearchCriteria } from '../types'

type Options = {
    search: BankStatementSearchCriteria
    hasOutflows: boolean
    isLoading: boolean
    hasError: boolean
}

export function useBankStatementSearchPrint({ search, hasOutflows, isLoading, hasError }: Options) {
    const [printError, setPrintError] = useState<string | null>(null)
    const canPrint = !isLoading && !hasError && hasOutflows

    const printReport = async () => {
        if (!canPrint) return
        try {
            await openAuthenticatedUrl(bankStatementReportPdfUrl(search))
            setPrintError(null)
        } catch (error) {
            setPrintError(error instanceof Error
                ? error.message
                : 'Could not open the bank statement outflow report PDF.')
        }
    }
    useKeyboardShortcuts({ onPrint: printReport })

    return { canPrint, printReport, printError }
}
