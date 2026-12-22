import { useEffect, useState } from 'react'
import { fetchLatestInvoiceNumber } from '../invoice-api'

export function useInvoiceNumberNavigation(routeInvoiceNumber: string | undefined) {
    const [result, setResult] = useState<{
        routeInvoiceNumber?: string; value?: string; error?: string
    }>({})

    useEffect(() => {
        const controller = new AbortController()
        void fetchLatestInvoiceNumber(controller.signal).then((value) => {
            setResult({ routeInvoiceNumber, value })
        }).catch((error: unknown) => {
            if (!(error instanceof DOMException && error.name === 'AbortError')) {
                setResult({
                    routeInvoiceNumber,
                    error: error instanceof Error ? error.message : 'Loading latest invoice failed',
                })
            }
        })
        return () => controller.abort()
    }, [routeInvoiceNumber])

    const invoiceNumber = routeInvoiceNumber ?? ''
    const currentValue = /^\d+$/.test(invoiceNumber) ? Number.parseInt(invoiceNumber, 10) : null
    const latest = result.routeInvoiceNumber === routeInvoiceNumber ? result.value : undefined
    const latestValue = latest && /^\d+$/.test(latest) ? Number.parseInt(latest, 10) : null
    const invoicePath = (value: number) => {
        const number = String(value).padStart(invoiceNumber.length, '0')
        return `/invoice/${encodeURIComponent(number)}`
    }

    return {
        previousInvoicePath: currentValue != null && currentValue > 1
            ? invoicePath(currentValue - 1) : undefined,
        nextInvoicePath: currentValue != null && latestValue != null && currentValue < latestValue
            ? invoicePath(currentValue + 1) : undefined,
        latestInvoiceNumberError: result.routeInvoiceNumber === routeInvoiceNumber ? result.error : undefined,
    }
}
