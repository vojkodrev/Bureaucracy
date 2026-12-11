import { useNavigate, useParams } from 'react-router-dom'
import DuplicateIdentifierAlert from '@/components/DuplicateIdentifierAlert'
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts'
import { useRecordDelete } from '@/hooks/useRecordDelete'
import CustomerDeleteAlert from './CustomerDeleteAlert'
import CustomerErrors from './CustomerErrors'
import CustomerForm from './CustomerForm'
import CustomerMenu from './CustomerMenu'
import UnsavedCustomerAlerts from './UnsavedCustomerAlerts'
import { postDeleteCustomer } from './customer-api'
import { useCustomerDraft } from './hooks/useCustomerDraft'
import { useCustomerDuplicate } from './hooks/useCustomerDuplicate'
import { useCustomerLoader } from './hooks/useCustomerLoader'
import { useCustomerRevert } from './hooks/useCustomerRevert'
import { useCustomerSave } from './hooks/useCustomerSave'
import { useUnsavedCustomerGuard } from './hooks/useUnsavedCustomerGuard'

function CustomerPage() {
    const { customerId: routeCustomerId } = useParams()
    const navigate = useNavigate()
    const draftState = useCustomerDraft()
    const { draft, hasUnsavedChanges, replaceCleanDraft } = draftState
    const guard = useUnsavedCustomerGuard(hasUnsavedChanges, () => draftState.markClean(draft))
    const loader = useCustomerLoader({
        routeCustomerId, replaceCleanDraft, disallowNavigation: guard.disallowNavigation,
    })
    const { record } = loader
    const duplicate = useCustomerDuplicate({
        hasSavedCustomer: record !== null, hasUnsavedChanges, navigate,
        clearRecord: () => loader.setRecord(null), setDraft: draftState.setDraft,
        preserveDuplicateDraft: loader.preserveDuplicateDraft, allowNavigation: guard.allowNavigation,
    })
    const save = useCustomerSave({
        routeCustomerId, record, draft, navigate, replaceCleanDraft,
        disabled: loader.isLoading || Boolean(loader.error) || duplicate.isDuplicating,
        setRecord: loader.setRecord, clearDuplicateError: duplicate.clearError,
        allowNavigation: guard.allowNavigation, reload: loader.reload,
    })
    const deletion = useRecordDelete({
        recordCode: routeCustomerId, recordId: record?.id ?? null,
        recordName: 'Customer', searchPath: '/customers/search',
        deleteRecord: (id) => postDeleteCustomer(record?.businessYear ?? '', id),
        disabled: loader.isLoading || Boolean(loader.error) || save.isSaving || duplicate.isDuplicating,
        allowNavigation: guard.allowNavigation, navigate,
    })
    const revert = useCustomerRevert({
        routeCustomerId, clearSaveError: save.clearError, clearDuplicateError: duplicate.clearError,
        reload: loader.reload, replaceCleanDraft,
    })

    const canSave = save.canSave && !deletion.dialogOpen && !deletion.isDeleting
    const requestSave = () => {
        if (canSave) void save.saveCustomer()
    }
    useKeyboardShortcuts({ onSave: requestSave })

    const errors = [
        ['load', 'Customer could not be loaded', 'The customer data could not be retrieved.', loader.error],
        ['next-id', 'Next customer ID could not be loaded', 'Enter a customer ID manually.', loader.nextIdError],
        ['save', 'Customer could not be saved', 'Your changes were not saved.', save.error],
        ['duplicate', 'Customer could not be duplicated', 'The new customer copy could not be prepared.', duplicate.error],
        ['delete', 'Customer could not be deleted', `The request to delete customer ${routeCustomerId} failed.`, deletion.error],
    ] as const

    return (
        <div className="max-w-5xl p-4">
            <CustomerErrors errors={errors} />
            <CustomerMenu
                canSave={canSave}
                canRevert={hasUnsavedChanges && !duplicate.isDuplicating && !deletion.isDeleting}
                canDuplicate={record !== null && !loader.isLoading && !save.isSaving && !deletion.isDeleting}
                canDelete={deletion.canDelete}
                isSaving={save.isSaving}
                isDuplicating={duplicate.isDuplicating}
                onSave={requestSave}
                onRevert={() => revert.setConfirmingRevert(true)}
                onDuplicate={duplicate.requestDuplicate}
                onDelete={deletion.requestDelete}
            />
            <CustomerDeleteAlert
                customerId={routeCustomerId}
                hasUnsavedChanges={hasUnsavedChanges}
                open={deletion.dialogOpen}
                canDelete={deletion.canDelete}
                isDeleting={deletion.isDeleting}
                onOpenChange={deletion.onDialogOpenChange}
                onDelete={() => { void deletion.confirmDelete() }}
            />
            <DuplicateIdentifierAlert
                open={save.duplicateIdWarning}
                recordName="customer"
                identifierLabel="Customer ID"
                identifier={draft.customerId.trim()}
                onOpenChange={save.setDuplicateIdWarning}
            />
            <UnsavedCustomerAlerts
                navigation={{ open: guard.isBlocked, onOpenChange: guard.onDialogOpenChange, onDiscard: guard.discardAndNavigate }}
                revert={{ open: revert.confirmingRevert, onOpenChange: revert.setConfirmingRevert, onDiscard: revert.performRevert }}
                duplicate={{
                    open: duplicate.confirmingDuplicate,
                    onOpenChange: duplicate.setConfirmingDuplicate,
                    onDiscard: () => { void duplicate.performDuplicate() },
                }}
            />
            <CustomerForm draft={draft} setField={draftState.setField} />
        </div>
    )
}

export default CustomerPage
