import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import BusinessYearSelect from '@/components/BusinessYearSelect'
import ErrorAlert from '@/components/ErrorAlert'
import { Button } from '@/components/ui/button'
import {
    Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { getSelectedBusinessYear, setSelectedBusinessYear } from '@/lib/business-year'
import { fetchBusinessYearCodes } from '@/lib/business-year-api'
import type { BusinessYear } from '@/lib/business-year-types'
import { toast } from '@/lib/toast'
import { moveDeliveryNote } from '../delivery-note-search/delivery-note-search-api'

type Props = {
    deliveryNoteId: number
    deliveryNoteNumber: string
    hasUnsavedChanges: boolean
    open: boolean
    onClose: () => void
}

export default function DeliveryNoteMoveDialog({
    deliveryNoteId, deliveryNoteNumber, hasUnsavedChanges, open, onClose,
}: Props) {
    const navigate = useNavigate()
    const [years, setYears] = useState<Pick<BusinessYear, 'code' | 'year'>[] | null>(null)
    const [loadError, setLoadError] = useState<string | null>(null)
    const [moveError, setMoveError] = useState<string | null>(null)
    const [targetBusinessYear, setTargetBusinessYear] = useState('')
    const [isMoving, setIsMoving] = useState(false)

    useEffect(() => {
        const controller = new AbortController()
        void fetchBusinessYearCodes(controller.signal).then((options) => {
            if (!controller.signal.aborted) setYears(options)
        }).catch((error: unknown) => {
            if (!controller.signal.aborted) {
                setLoadError(error instanceof Error ? error.message : 'Loading business years failed')
            }
        })
        return () => controller.abort()
    }, [])

    const canMove = Boolean(targetBusinessYear) && !isMoving && !hasUnsavedChanges

    async function move() {
        if (!canMove) return
        setIsMoving(true)
        setMoveError(null)
        let newNumber: string
        try {
            newNumber = await moveDeliveryNote(deliveryNoteId, targetBusinessYear)
        } catch (error) {
            setMoveError(error instanceof Error ? error.message : 'Moving the delivery note failed')
            setIsMoving(false)
            return
        }

        const targetYear = years?.find(({ code }) => code === targetBusinessYear)?.year
        setSelectedBusinessYear(targetBusinessYear)
        toast.add({
            title: 'Delivery note moved',
            description: `Delivery note ${deliveryNoteNumber} is now ${newNumber} in business year ${targetYear ?? targetBusinessYear}.`,
            type: 'success',
        })
        onClose()
        const search = new URLSearchParams({ deliveryNoteNumber: newNumber })
        navigate(`/delivery-notes/search?${search}`, { replace: true })
    }

    return (
        <Dialog open={open} onOpenChange={(nextOpen) => {
            if (nextOpen || isMoving) return
            onClose()
        }}>
            <DialogContent
                keepMounted
                showCloseButton={!isMoving}
                className="max-h-[calc(100vh-2rem)] overflow-x-hidden overflow-y-auto"
            >
                <DialogHeader>
                    <DialogTitle>Move delivery note {deliveryNoteNumber}</DialogTitle>
                    <DialogDescription>
                        {hasUnsavedChanges
                            ? 'Save your changes before moving this delivery note.'
                            : 'The delivery note and its line items will move to the selected business year and receive the next delivery note number.'}
                    </DialogDescription>
                </DialogHeader>
                {loadError && <ErrorAlert title="Business years could not be loaded" description="" error={loadError} />}
                {moveError && <ErrorAlert title="Delivery note could not be moved" description="" error={moveError} />}
                <Field>
                    <FieldLabel htmlFor="delivery-note-target-year">Destination business year</FieldLabel>
                    <BusinessYearSelect
                        id="delivery-note-target-year"
                        years={years ?? []}
                        excludedCode={getSelectedBusinessYear()}
                        loading={years === null && loadError === null}
                        disabled={years === null || isMoving || hasUnsavedChanges}
                        onChange={setTargetBusinessYear}
                    />
                </Field>
                <DialogFooter>
                    <Button type="button" variant="outline" disabled={isMoving} onClick={onClose}>Cancel</Button>
                    <Button type="button" disabled={!canMove} onClick={() => { void move() }}>
                        {isMoving ? 'Moving…' : 'Move delivery note'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
