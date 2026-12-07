import { useEffect, useEffectEvent } from 'react'

export function useInvoiceKeyboardShortcuts(requestSave: () => Promise<boolean>, printInvoice: () => Promise<void>) {
    const save = useEffectEvent(requestSave)
    const print = useEffectEvent(printInvoice)

    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (!(event.ctrlKey || event.metaKey)) return
            const key = event.key.toLowerCase()
            if (key !== 's' && key !== 'p') return
            event.preventDefault()
            if (document.querySelector('[role="dialog"][data-open], [role="alertdialog"][data-open]')) return
            if (key === 's') void save()
            else void print()
        }
        window.addEventListener('keydown', handleKeyDown)
        return () => window.removeEventListener('keydown', handleKeyDown)
    }, [])
}
