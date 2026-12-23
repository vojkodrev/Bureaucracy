import { useState } from 'react'

type ConversionSession = {
    documentNumber: string | undefined
    conversionDate: Date | null | undefined
    open: boolean
}

export function useGoodsReceiptConversionDialog(
    documentNumber: string | undefined,
    conversionDate: Date | null | undefined,
) {
    const [session, setSession] = useState<ConversionSession | null>(null)

    if (session && session.documentNumber !== documentNumber) {
        setSession(null)
    }

    function openDialog() {
        setSession((current) => current
            ? { ...current, open: true }
            : { documentNumber, conversionDate, open: true },
        )
    }

    const dialogProps = session && {
        conversionDate: session.conversionDate,
        open: session.open,
        onMinimize: () => setSession({ ...session, open: false }),
        onClose: () => setSession(null),
    }

    return { openDialog, dialogProps }
}
