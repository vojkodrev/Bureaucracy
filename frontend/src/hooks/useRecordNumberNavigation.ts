import { useEffect, useState } from 'react'

export function useRecordNumberNavigation(
    routeNumber: string | undefined,
    recordName: string,
    routePrefix: string,
    fetchLatestNumber: (signal: AbortSignal) => Promise<string | null | undefined>,
) {
    const [result, setResult] = useState<{
        routeNumber?: string
        value?: string | null
        error?: string
    }>({})

    useEffect(() => {
        const controller = new AbortController()
        void fetchLatestNumber(controller.signal).then((value) => {
            if (!controller.signal.aborted) setResult({ routeNumber, value })
        }).catch((error: unknown) => {
            if (controller.signal.aborted) return
            setResult({
                routeNumber,
                error: error instanceof Error ? error.message : `Loading latest ${recordName} failed`,
            })
        })
        return () => controller.abort()
    }, [fetchLatestNumber, recordName, routeNumber])

    const number = routeNumber ?? ''
    const currentValue = /^\d+$/.test(number) ? Number.parseInt(number, 10) : null
    const currentResult = result.routeNumber === routeNumber ? result : undefined
    const latest = currentResult?.value
    const latestValue = latest && /^\d+$/.test(latest) ? Number.parseInt(latest, 10) : null
    const recordPath = (value: number) =>
        `${routePrefix}/${encodeURIComponent(String(value).padStart(number.length, '0'))}`

    return {
        previousPath: currentValue != null && currentValue > 1 ? recordPath(currentValue - 1) : undefined,
        nextPath: currentValue != null && latestValue != null && currentValue < latestValue
            ? recordPath(currentValue + 1) : undefined,
        error: currentResult?.error,
    }
}
