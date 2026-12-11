import { useEffect, useRef, useState } from 'react'
import type { NavigateFunction } from 'react-router-dom'
import { dateForApi, dateForInput } from '@/lib/dates'
import { fetchBankStatementNumberByDate } from '@/pages/bank-statement/bank-statement-api'
import type { BankStatementConversion } from '@/pages/bank-statement/hooks/useBankStatementDraft'
import type { InvoiceDraft } from './useInvoiceDraft'

type Options = {
    draft: InvoiceDraft
    total: number
    navigate: NavigateFunction
    allowNavigation: () => void
}

export function useInvoiceBankStatementConversion({ draft, total, navigate, allowNavigation }: Options) {
    const request = useRef<AbortController | null>(null)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => () => {
        request.current?.abort()
        request.current = null
    }, [draft])

    const convertToBankStatement = async () => {
        if (request.current) return
        const { serviceDate, invoiceNumber, customerId, customerName } = draft
        if (!serviceDate) {
            setError('Enter a service date before converting the invoice.')
            return
        }

        const controller = new AbortController()
        request.current = controller
        setError(null)
        try {
            const number = await fetchBankStatementNumberByDate(serviceDate, 'EXACT', controller.signal)
            if (controller.signal.aborted) return
            const conversion: BankStatementConversion = {
                serviceDate: dateForInput(serviceDate),
                entry: {
                    id: -1,
                    statementId: 0,
                    statementNumber: null,
                    paymentDate: dateForApi(serviceDate),
                    customerId: customerId.trim() || null,
                    customerName: customerName.trim() || null,
                    transactionType: null,
                    transactionTypeId: null,
                    outflow: total < 0 ? -total : null,
                    inflow: total >= 0 ? total : null,
                    documentNumber: invoiceNumber.trim(),
                    reference: null,
                    endToEndId: null,
                    purpose: null,
                },
            }
            allowNavigation()
            navigate(number === null ? '/bank-statement' : `/bank-statement/${number}`, {
                state: { bankStatementConversion: conversion },
            })
        } catch (cause) {
            if (!controller.signal.aborted) {
                setError(cause instanceof Error ? cause.message : 'Checking for a matching bank statement failed.')
            }
        } finally {
            if (request.current === controller) request.current = null
        }
    }

    return { convertToBankStatement, error }
}
