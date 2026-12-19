import { useState } from 'react'
import { sendDocumentEmail, type DocumentEmailFields } from '@/lib/document-email'
import { toast } from '@/lib/toast'

type Options = {
    deliveryNoteNumber: string
    businessYear: number | null
    canEmail: boolean
    canSave: boolean
    onSave: () => void
}

export function useDeliveryNoteEmail({
    deliveryNoteNumber,
    businessYear,
    canEmail,
    canSave,
    onSave,
}: Options) {
    const [dialogOpen, setDialogOpen] = useState(false)
    const [confirmingUnsavedEmail, setConfirmingUnsavedEmail] = useState(false)
    const number = deliveryNoteNumber.trim()
    const emailDocumentNumber = businessYear ? `${number}/${businessYear}` : number

    const requestEmail = () => {
        if (canEmail) setDialogOpen(true)
        else if (canSave) setConfirmingUnsavedEmail(true)
    }

    const saveBeforeEmail = () => {
        setConfirmingUnsavedEmail(false)
        onSave()
    }

    const sendEmail = async (fields: DocumentEmailFields) => {
        if (!canEmail) throw new Error('Save the delivery note before sending the email.')
        await sendDocumentEmail('delivery-notes', number, fields)
        toast.add({
            title: 'Delivery note emailed',
            description: `Delivery note ${number} was sent to ${fields.recipient}.`,
            type: 'success',
        })
    }

    return {
        dialogOpen,
        setDialogOpen,
        confirmingUnsavedEmail,
        setConfirmingUnsavedEmail,
        defaultSubject: `Drevi d.o.o. - Dobavnica ${emailDocumentNumber}`,
        defaultMessage: `Pozdravljeni,\n\nv priponki vam pošiljamo dobavnico ${emailDocumentNumber}.\n\nLep pozdrav, Drevi d.o.o. 041 693 605`,
        requestEmail,
        saveBeforeEmail,
        sendEmail,
    }
}
