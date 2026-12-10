import { useEffect, useEffectEvent } from 'react'

type ShortcutHandler = () => void | Promise<unknown>

type Options = {
    onSave?: ShortcutHandler | undefined
    onPrint?: ShortcutHandler | undefined
}

export function useKeyboardShortcuts({ onSave, onPrint }: Options) {
    const hasShortcuts = Boolean(onSave || onPrint)
    const handleShortcut = useEffectEvent((event: KeyboardEvent) => {
        if (!(event.ctrlKey || event.metaKey)) return

        const key = event.key.toLowerCase()
        const handler = key === 's' ? onSave : key === 'p' ? onPrint : undefined
        if (!handler) return

        event.preventDefault()
        if (document.querySelector('[role="dialog"][data-open], [role="alertdialog"][data-open]')) return
        void handler()
    })

    useEffect(() => {
        if (!hasShortcuts) return
        const handleKeyDown = (event: KeyboardEvent) => handleShortcut(event)
        window.addEventListener('keydown', handleKeyDown)
        return () => window.removeEventListener('keydown', handleKeyDown)
    }, [hasShortcuts])
}
