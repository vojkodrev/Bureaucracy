import { useState } from 'react'
import { customerDraft, type CustomerDraft } from '../customer-draft'

export function useCustomerDraft() {
    const [draft, setDraft] = useState(customerDraft)
    const [cleanDraft, setCleanDraft] = useState(() => JSON.stringify(customerDraft()))

    function setField(field: keyof CustomerDraft, value: string) {
        setDraft((current) => ({ ...current, [field]: value }))
    }

    function markClean(nextDraft: CustomerDraft) {
        setCleanDraft(JSON.stringify(nextDraft))
    }

    function replaceCleanDraft(nextDraft: CustomerDraft) {
        setDraft(nextDraft)
        markClean(nextDraft)
    }

    return { draft, setDraft, setField, markClean, replaceCleanDraft, hasUnsavedChanges: JSON.stringify(draft) !== cleanDraft }
}
