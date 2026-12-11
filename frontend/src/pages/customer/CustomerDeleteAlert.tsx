import {
    AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
    AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'

type Props = {
    customerId?: string
    hasUnsavedChanges: boolean
    open: boolean
    canDelete: boolean
    isDeleting: boolean
    onOpenChange: (open: boolean) => void
    onDelete: () => void
}

export default function CustomerDeleteAlert({
    customerId, hasUnsavedChanges, open, canDelete, isDeleting, onOpenChange, onDelete,
}: Props) {
    return (
        <AlertDialog open={open} onOpenChange={onOpenChange}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>Delete customer {customerId}?</AlertDialogTitle>
                    <AlertDialogDescription>
                        This permanently deletes the saved customer.
                        {hasUnsavedChanges && ' Your unsaved changes will also be lost.'}
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
                    <Button type="button" variant="destructive" disabled={!canDelete} onClick={onDelete}>
                        {isDeleting ? 'Deleting…' : 'Delete customer'}
                    </Button>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    )
}
