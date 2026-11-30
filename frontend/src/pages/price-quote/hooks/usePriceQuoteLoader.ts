import { useEffect, useEffectEvent, useRef, useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import { fetchBusinessYear } from '@/lib/business-year-api'
import { dateFromSearchValue } from '@/lib/dates'
import { currencyCents, sumCurrencyCents } from '@/lib/numbers'
import { cityWithoutPostalCode } from '@/lib/postal-address'
import { toast } from '@/lib/toast'
import {
    fetchTextTemplate,
    TextTemplateDocumentType,
} from '@/lib/text-template-api'
import {
    fetchNextPriceQuoteNumber, fetchPriceQuote,
} from '@/pages/price-quote-search/price-quote-search-api'
import type { PriceQuote } from '@/pages/price-quote-search/types'
import { emptyPriceQuoteDraft, type PriceQuoteConversionDraft, type PriceQuoteDraft } from './usePriceQuoteDraft'

export type PriceQuoteRequestErrors = Partial<Record<
    | 'nextPriceQuoteNumber' | 'priceQuoteTextTemplate' | 'businessYear'
    | 'currentBusinessYear' | 'duplicatePriceQuoteNumber' | 'customerPaymentTerm', string
>>

const errorMessage = (error: unknown, fallback: string) =>
    error instanceof Error ? error.message : fallback
const wasAborted = (error: unknown) => error instanceof DOMException && error.name === 'AbortError'
const dateFromValue = (value: string | null | undefined) =>
    value ? dateFromSearchValue(value.slice(0, 10)) : undefined

function draftFromPriceQuote(priceQuote: PriceQuote): PriceQuoteDraft {
    return {
        quoteNumber: priceQuote.quoteNumber,
        customerId: priceQuote.customerCode ?? '', customerName: priceQuote.customerName ?? '',
        customerAddress: priceQuote.customerAddress ?? '',
        customerPostalCode: priceQuote.customerPostalCode ?? '',
        customerCity: cityWithoutPostalCode(
            priceQuote.customerCity, priceQuote.customerPostalCode,
        ),
        customerCountry: priceQuote.customerCountry ?? '',
        issueDate: dateFromValue(priceQuote.issueDate), dueDate: dateFromValue(priceQuote.dueDate),
        introductoryText: priceQuote.introductoryText ?? '',
        purchaseOrderNumber: priceQuote.purchaseOrderNumber ?? '',
        closingText: priceQuote.closingText ?? '', items: priceQuote.items ?? [],
    }
}

type Options = {
    routeQuoteNumber?: string
    invoiceConversion?: PriceQuoteConversionDraft
    replaceDraft: Dispatch<SetStateAction<PriceQuoteDraft>>
    markClean: (draft: PriceQuoteDraft) => void
    markUnsaved: () => void
    clearCleanDraft: () => void
    disallowNavigation: () => void
}

export function usePriceQuoteLoader({
    routeQuoteNumber, invoiceConversion, replaceDraft, markClean, markUnsaved, clearCleanDraft, disallowNavigation,
}: Options) {
    const preserveDuplicateRef = useRef(false)
    const pendingRevertRef = useRef(false)
    const [priceQuoteId, setPriceQuoteId] = useState<number | null>(null)
    const [businessYear, setBusinessYear] = useState<number | null>(null)
    const [reloadVersion, setReloadVersion] = useState(0)
    const [requestErrors, setRequestErrors] = useState<PriceQuoteRequestErrors>({})
    const replaceLoadedDraft = useEffectEvent(replaceDraft)
    const markLoadedDraftClean = useEffectEvent(markClean)
    const markLoadedDraftUnsaved = useEffectEvent(markUnsaved)
    const clearLoadedDraft = useEffectEvent(clearCleanDraft)
    const finishNavigation = useEffectEvent(disallowNavigation)
    const requestKey = `${routeQuoteNumber ?? ''}:${reloadVersion}`
    const [loadResult, setLoadResult] = useState({
        requestKey: '__initial__', error: null as string | null,
    })
    const [warningResult, setWarningResult] = useState({
        requestKey: '__initial__', warnings: [] as string[],
        storedTotal: null as number | null,
    })
    const isLoading = Boolean(routeQuoteNumber) && loadResult.requestKey !== requestKey
    const error = loadResult.requestKey === requestKey ? loadResult.error : null
    const warnings = warningResult.requestKey === requestKey ? warningResult.warnings : []
    const storedTotal = warningResult.requestKey === requestKey ? warningResult.storedTotal : null

    useEffect(() => {
        if (!routeQuoteNumber) return
        const controller = new AbortController()
        void fetchPriceQuote(routeQuoteNumber, controller.signal).then((priceQuote) => {
            const nextDraft = draftFromPriceQuote(priceQuote)
            const headerTotal = currencyCents(priceQuote.amount ?? 0)
            const lineTotal = sumCurrencyCents(
                (priceQuote.items ?? []).map((item) => item.grossAmount),
            )
            const hasInconsistentLine = (priceQuote.items ?? []).some((item) => {
                const netTotal = currencyCents(item.netAmount ?? 0)
                const vatTotal = currencyCents(
                    (item.netAmount ?? 0) * (item.taxRate ?? 0) / 100,
                )
                return currencyCents(item.grossAmount ?? 0) !== netTotal + vatTotal
            })
            setPriceQuoteId(priceQuote.id ?? null)
            replaceLoadedDraft(nextDraft)
            markLoadedDraftClean(nextDraft)
            finishNavigation()
            setLoadResult({ requestKey, error: null })
            setWarningResult({
                requestKey,
                warnings: [
                    ...(headerTotal === lineTotal ? [] : ['price-quote-total']),
                    ...(hasInconsistentLine ? ['price-quote-line-total'] : []),
                ],
                storedTotal: headerTotal === lineTotal ? null : (priceQuote.amount ?? 0),
            })
            if (pendingRevertRef.current) {
                pendingRevertRef.current = false
                toast.add({
                    title: 'Price quote reverted',
                    description: `Price quote ${priceQuote.quoteNumber} was restored to its last saved version.`,
                    type: 'success',
                })
            }
        }).catch((requestError: unknown) => {
            if (wasAborted(requestError)) return
            pendingRevertRef.current = false
            setLoadResult({ requestKey, error: errorMessage(requestError, 'Loading price quote failed') })
            setWarningResult({ requestKey, warnings: [], storedTotal: null })
        })
        return () => controller.abort()
    }, [requestKey, routeQuoteNumber])

    useEffect(() => {
        if (routeQuoteNumber) return
        if (preserveDuplicateRef.current) {
            preserveDuplicateRef.current = false
            finishNavigation()
            return
        }
        finishNavigation()
        const initialDraft: PriceQuoteDraft = {
            ...emptyPriceQuoteDraft(), ...invoiceConversion, issueDate: new Date(),
        }
        setPriceQuoteId(null)
        replaceLoadedDraft(initialDraft)
        if (invoiceConversion) markLoadedDraftUnsaved()
        else clearLoadedDraft()
        setRequestErrors((current) => ({
            ...current, nextPriceQuoteNumber: undefined, priceQuoteTextTemplate: undefined,
        }))
        const controller = new AbortController()
        const templatePromise = invoiceConversion ? Promise.resolve(null) : fetchTextTemplate(
            TextTemplateDocumentType.PriceQuote,
            controller.signal,
        )
            .catch((requestError: unknown) => {
                if (!wasAborted(requestError)) setRequestErrors((current) => ({
                    ...current,
                    priceQuoteTextTemplate: errorMessage(requestError, 'Loading price quote text template failed'),
                }))
                return { introductoryText: null, closingText: null }
            })
        void Promise.all([fetchNextPriceQuoteNumber(controller.signal), templatePromise])
            .then(([quoteNumber, template]) => {
                if (controller.signal.aborted) return
                setRequestErrors((current) => ({ ...current, nextPriceQuoteNumber: undefined }))
                if (invoiceConversion) {
                    replaceLoadedDraft((current) => current.quoteNumber ? current : { ...current, quoteNumber })
                    return
                }
                const nextDraft = {
                    ...initialDraft, quoteNumber,
                    introductoryText: template?.introductoryText ?? '',
                    closingText: template?.closingText ?? '',
                }
                replaceLoadedDraft(nextDraft)
                markLoadedDraftClean(nextDraft)
            }).catch((requestError: unknown) => {
                if (!wasAborted(requestError)) setRequestErrors((current) => ({
                    ...current,
                    nextPriceQuoteNumber: errorMessage(requestError, 'Loading next price quote number failed'),
                }))
            })
        return () => controller.abort()
    }, [routeQuoteNumber, invoiceConversion])

    useEffect(() => {
        const controller = new AbortController()
        void fetchBusinessYear(controller.signal).then(setBusinessYear).catch((requestError: unknown) => {
            if (!wasAborted(requestError)) setRequestErrors((current) => ({
                ...current, businessYear: errorMessage(requestError, 'Loading business year failed'),
            }))
        })
        return () => controller.abort()
    }, [])

    return {
        priceQuoteId, setPriceQuoteId, businessYear, setBusinessYear, isLoading, error, warnings,
        storedTotal,
        requestErrors, setRequestErrors,
        reload: () => {
            pendingRevertRef.current = true
            setReloadVersion((version) => version + 1)
        },
        reloadAfterSave: () => setReloadVersion((version) => version + 1),
        preserveDuplicateDraft: () => { preserveDuplicateRef.current = true },
    }
}
