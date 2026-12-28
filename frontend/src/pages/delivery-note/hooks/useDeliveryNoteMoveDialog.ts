import { useState } from 'react'

export function useDeliveryNoteMoveDialog(deliveryNoteNumber: string | undefined) {
    const [openNoteNumber, setOpenNoteNumber] = useState<string>()

    if (openNoteNumber !== undefined && openNoteNumber !== deliveryNoteNumber) {
        setOpenNoteNumber(undefined)
    }

    function openDialog() {
        setOpenNoteNumber(deliveryNoteNumber)
    }

    const dialogProps = openNoteNumber && openNoteNumber === deliveryNoteNumber ? {
        deliveryNoteNumber: openNoteNumber,
        open: true,
        onClose: () => setOpenNoteNumber(undefined),
    } : null

    return { openDialog, dialogProps }
}
