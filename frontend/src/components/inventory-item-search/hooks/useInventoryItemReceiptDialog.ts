import { useState } from 'react'
import type { InventoryItem } from '@/lib/inventory-item-types'

type ReceiptSession = {
    item: InventoryItem
    open: boolean
}

export function useInventoryItemReceiptDialog() {
    const [session, setSession] = useState<ReceiptSession | null>(null)

    function openReceipt(item: InventoryItem) {
        setSession({ item, open: true })
    }

    const receiptDialog = session && {
        item: session.item,
        open: session.open,
        onMinimize: () => setSession({ ...session, open: false }),
        onClose: () => setSession(null),
    }

    return { openReceipt, receiptDialog }
}
