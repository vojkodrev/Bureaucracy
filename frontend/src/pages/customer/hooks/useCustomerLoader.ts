import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { getSelectedBusinessYear } from '@/lib/business-year'
import { fetchCustomer, fetchNextCustomerId } from '../customer-api'
import { customerDraft, type CustomerDraft } from '../customer-draft'

export type CustomerRecord = { id: number; businessYear: string }

type Options = {
    routeCustomerId?: string
    replaceCleanDraft: (draft: CustomerDraft) => void
    disallowNavigation: () => void
}

type LoadResult = { requestKey: string; error: string | null; nextIdError?: string }

export function useCustomerLoader({ routeCustomerId, replaceCleanDraft, disallowNavigation }: Options) {
    const preserveDuplicateRef = useRef(false)
    const [record, setRecord] = useState<CustomerRecord | null>(null)
    const [reloadVersion, setReloadVersion] = useState(0)
    const finishNavigation = useEffectEvent(disallowNavigation)
    const requestKey = `${routeCustomerId ?? ''}:${reloadVersion}`
    const [loadResult, setLoadResult] = useState<LoadResult>({ requestKey: '', error: null })
    const currentResult = loadResult.requestKey === requestKey ? loadResult : null
    const applyLoadedDraft = useEffectEvent((draft: CustomerDraft, loadedRecord: CustomerRecord | null) => {
        setRecord(loadedRecord)
        replaceCleanDraft(draft)
        setLoadResult({ requestKey, error: null })
    })

    useEffect(() => {
        const controller = new AbortController()
        const { signal } = controller
        const businessYear = getSelectedBusinessYear()

        if (routeCustomerId) {
            void fetchCustomer(businessYear, routeCustomerId, signal).then((customer) => {
                if (signal.aborted) return
                if (!customer) throw new Error(`Customer ${routeCustomerId} was not found`)
                applyLoadedDraft(customerDraft(customer), { id: customer.id, businessYear })
                finishNavigation()
            }).catch((error: unknown) => {
                if (signal.aborted) return
                setLoadResult({ requestKey, error: error instanceof Error ? error.message : 'Loading customer failed' })
            })
            return () => controller.abort()
        }

        finishNavigation()
        if (preserveDuplicateRef.current) {
            preserveDuplicateRef.current = false
            return
        }

        const emptyDraft = customerDraft()
        applyLoadedDraft(emptyDraft, null)
        void fetchNextCustomerId(businessYear, signal).then((customerId) => {
            if (signal.aborted) return
            applyLoadedDraft({ ...emptyDraft, customerId }, null)
        }).catch((error: unknown) => {
            if (signal.aborted) return
            setLoadResult({
                requestKey, error: null,
                nextIdError: error instanceof Error ? error.message : 'Loading the next customer ID failed',
            })
        })
        return () => controller.abort()
    }, [requestKey, routeCustomerId])

    return {
        record, setRecord,
        isLoading: Boolean(routeCustomerId) && !currentResult,
        error: currentResult?.error,
        nextIdError: currentResult?.nextIdError,
        reload: () => setReloadVersion((version) => version + 1),
        preserveDuplicateDraft: () => { preserveDuplicateRef.current = true },
    }
}
