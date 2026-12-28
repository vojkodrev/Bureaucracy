import { useNavigate, useParams } from 'react-router-dom'
import EmailDocumentDialog from '@/components/EmailDocumentDialog'
import ErrorAlert from '@/components/ErrorAlert'
import RecordNavigationLinks from '@/components/RecordNavigationLinks'
import WarningAlert from '@/components/WarningAlert'
import { useDocumentConversionGuard } from '@/hooks/useDocumentConversionGuard'
import { useRecordDelete } from '@/hooks/useRecordDelete'
import { deleteDeliveryNote, fetchLatestDeliveryNoteNumber } from '@/pages/delivery-note-search/delivery-note-search-api'
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
    AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { Textarea } from '@/components/ui/textarea'
import GoodsReceiptConversionDialog from '../goods-receipt/GoodsReceiptConversionDialog'
import { useGoodsReceiptConversionDialog } from '../goods-receipt/hooks/useGoodsReceiptConversionDialog'
import CustomerInputFields from '../invoice/CustomerInputFields'
import Products from '../invoice/Products'
import SaveBeforeConversionAlert from '../invoice/SaveBeforeConversionAlert'
import DeliveryNoteAlert from './DeliveryNoteAlert'
import DeliveryNoteGeneralInformation from './DeliveryNoteGeneralInformation'
import DeliveryNoteMenu from './DeliveryNoteMenu'
import DeliveryNoteMoveDialog from './DeliveryNoteMoveDialog'
import DeliveryNoteNumberAlert from './DeliveryNoteNumberAlert'
import DeliveryNoteSummary from './DeliveryNoteSummary'
import { useDeliveryNoteDraft } from './hooks/useDeliveryNoteDraft'
import { useDeliveryNoteDuplicate } from './hooks/useDeliveryNoteDuplicate'
import { useDeliveryNoteEmail } from './hooks/useDeliveryNoteEmail'
import { useDeliveryNoteInvoiceConversion } from './hooks/useDeliveryNoteInvoiceConversion'
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts'
import { useDeliveryNoteLoader } from './hooks/useDeliveryNoteLoader'
import { useDeliveryNoteMoveDialog } from './hooks/useDeliveryNoteMoveDialog'
import { useRecordNumberNavigation } from '@/hooks/useRecordNumberNavigation'
import { useDeliveryNoteNumberRefresh } from './hooks/useDeliveryNoteNumberRefresh'
import { useDeliveryNotePrint } from './hooks/useDeliveryNotePrint'
import { useDeliveryNoteRevert } from './hooks/useDeliveryNoteRevert'
import { useDeliveryNoteSave } from './hooks/useDeliveryNoteSave'
import { useUnsavedDeliveryNoteGuard } from './hooks/useUnsavedDeliveryNoteGuard'

export default function DeliveryNotePage() {
    const { deliveryNoteNumber: routeNumber } = useParams()
    const navigate = useNavigate()
    const moveDialog = useDeliveryNoteMoveDialog(routeNumber)
    const draftState = useDeliveryNoteDraft()
    const { draft, setDraft, setField } = draftState
    const goodsReceiptConversion = useGoodsReceiptConversionDialog(
        routeNumber, draft.deliveryDate ?? draft.issueDate,
    )
    const guard = useUnsavedDeliveryNoteGuard(
        draftState.hasUnsavedChanges,
    )
    const loader = useDeliveryNoteLoader({
        routeNumber,
        replaceDraft: setDraft,
        markClean: draftState.markClean,
        clearCleanDraft: draftState.clearCleanDraft,
        disallowNavigation: guard.disallowNavigation,
    })
    const navigation = useRecordNumberNavigation(routeNumber, 'delivery note', '/delivery-note', fetchLatestDeliveryNoteNumber)
    const invoiceConversion = useDeliveryNoteInvoiceConversion({
        draft,
        businessYear: loader.businessYear,
        navigate,
        allowNavigation: guard.allowNavigation,
    })
    const save = useDeliveryNoteSave({
        deliveryNoteId: loader.deliveryNoteId,
        draft,
        routeNumber,
        isLoading: loader.isLoading,
        loadError: loader.error,
        navigate,
        markClean: draftState.markClean,
        allowNavigation: guard.allowNavigation,
        reloadAfterSave: loader.reloadAfterSave,
    })
    const duplicate = useDeliveryNoteDuplicate({
        deliveryNoteId: loader.deliveryNoteId,
        businessYear: loader.businessYear,
        draft,
        hasUnsavedChanges: draftState.hasUnsavedChanges,
        navigate,
        replaceDraft: setDraft,
        markUnsaved: draftState.markUnsaved,
        setDeliveryNoteId: loader.setDeliveryNoteId,
        setBusinessYear: loader.setBusinessYear,
        setRequestErrors: loader.setRequestErrors,
        preserveDuplicateDraft: loader.preserveDuplicateDraft,
        allowNavigation: guard.allowNavigation,
    })
    const { requestConversion, confirmingUnsavedConversion, setConfirmingUnsavedConversion } = useDocumentConversionGuard(
        !loader.isLoading && !loader.error && !save.isSaving && !duplicate.isDuplicating,
        loader.deliveryNoteId != null && !draftState.hasUnsavedChanges,
    )
    const deletion = useRecordDelete({
        recordCode: routeNumber,
        recordId: loader.deliveryNoteId,
        recordName: 'Delivery note',
        searchPath: '/delivery-notes/search',
        deleteRecord: deleteDeliveryNote,
        disabled: loader.isLoading || Boolean(loader.error) || save.isSaving || duplicate.isDuplicating,
        allowNavigation: guard.allowNavigation,
        navigate,
    })
    const print = useDeliveryNotePrint({
        deliveryNoteId: loader.deliveryNoteId,
        deliveryNoteNumber: draft.deliveryNoteNumber,
        hasUnsavedChanges: draftState.hasUnsavedChanges,
        isLoading: loader.isLoading,
        loadError: loader.error,
        isSaving: save.isSaving,
        isDuplicating: duplicate.isDuplicating,
        canSave: save.canSave,
    })
    const email = useDeliveryNoteEmail({
        deliveryNoteNumber: draft.deliveryNoteNumber,
        businessYear: loader.businessYear,
        canEmail: print.canPrint,
        canSave: save.canSave,
        onSave: save.requestSave,
    })
    const revert = useDeliveryNoteRevert({
        routeNumber,
        hasUnsavedChanges: draftState.hasUnsavedChanges,
        isLoading: loader.isLoading,
        isSaving: save.isSaving,
        isDuplicating: duplicate.isDuplicating,
        clearErrors: () => {
            save.setSaveError(null)
            print.setPrintError(null)
        },
        reload: loader.reload,
    })
    useKeyboardShortcuts({ onSave: save.requestSave, onPrint: print.printDeliveryNote })

    const numberRefresh = useDeliveryNoteNumberRefresh({
        deliveryNoteNumber: draft.deliveryNoteNumber,
        disabled: loader.isLoading || save.isSaving || duplicate.isDuplicating,
        setDraft,
        setRequestErrors: loader.setRequestErrors,
    })

    const errors = [
        [
            'load',
            'Delivery note could not be loaded',
            'The delivery note data could not be retrieved.',
            loader.error,
        ],
        [
            'save',
            'Delivery note could not be saved',
            'Your changes were not saved.',
            save.saveError,
        ],
        [
            'print',
            'Delivery note could not be printed',
            'The PDF could not be prepared.',
            print.printError,
        ],
        [
            'delete',
            'Delivery note could not be deleted',
            `The request to delete delivery note ${routeNumber} failed.`,
            deletion.error,
        ],
        [
            'navigation',
            'Latest delivery note could not be loaded',
            'Number navigation may be unavailable.',
            navigation.error,
        ],
        [
            'next',
            'Next delivery note number could not be loaded',
            'Enter the delivery note number manually.',
            loader.requestErrors.nextNumber,
        ],
        [
            'template',
            'Delivery note text template could not be loaded',
            'The new note was opened without default text.',
            loader.requestErrors.textTemplate,
        ],
        [
            'year',
            'Business year could not be loaded',
            'Business-year details are unavailable.',
            loader.requestErrors.businessYear,
        ],
        [
            'duplicate',
            'Delivery note could not be duplicated',
            'The duplicate draft could not be prepared.',
            loader.requestErrors.currentBusinessYear,
        ],
        [
            'convert',
            'Delivery note could not be converted',
            'The invoice draft could not be prepared.',
            invoiceConversion.error,
        ],
    ] as const
    const warnings = [
        ['delivery-note-total', 'Delivery note total is inconsistent', 'The stored delivery note total does not equal the sum of its lines.', 'Review and save the delivery note to correct its total.'],
        ['delivery-note-line-total', 'Delivery note line total is inconsistent', 'At least one line gross amount does not equal its net amount plus VAT.', 'Review and save the delivery note lines to correct their totals.'],
    ] as const
    const hasWarnings = warnings.some(([key]) => loader.warnings.includes(key))

    return (
        <div className="max-w-6xl p-4">
            {(errors.some(([, , , error]) => error) || hasWarnings) && (
                <div className="mb-6 space-y-2">
                    {errors.map(([key, title, description, error]) => (
                        error && (
                            <ErrorAlert
                                key={key}
                                title={title}
                                description={description}
                                error={error}
                            />
                        )
                    ))}
                    {warnings.map(([key, title, description, warning]) =>
                        loader.warnings.includes(key) && (
                            <WarningAlert key={key} title={title}
                                description={description} warning={warning} />
                        ))}
                </div>
            )}
            <div className="mb-6 flex items-center gap-2">
                <DeliveryNoteMenu
                    canSave={save.canSave}
                    canPrint={print.canRequestPrint}
                    canEmail={print.canRequestPrint}
                    canRevert={revert.canRevert}
                    canDelete={deletion.canDelete}
                    canMove={deletion.canDelete}
                    canDuplicate={
                        loader.deliveryNoteId != null
                        && !loader.isLoading
                        && !save.isSaving
                    }
                    isSaving={save.isSaving}
                    isDuplicating={duplicate.isDuplicating}
                    onSave={() => { void save.requestSave() }}
                    onPrint={print.printDeliveryNote}
                    onEmail={email.requestEmail}
                    onRevert={revert.requestRevert}
                    onDuplicate={() => { void duplicate.duplicate() }}
                    onDelete={deletion.requestDelete}
                    onMove={moveDialog.openDialog}
                    onConvertToInvoice={() => requestConversion(invoiceConversion.convertToInvoice)}
                    onConvertToGoodsReceipt={() => requestConversion(goodsReceiptConversion.openDialog)}
                />
                {goodsReceiptConversion.dialogProps && (
                    <GoodsReceiptConversionDialog
                        {...goodsReceiptConversion.dialogProps}
                        source="Delivery note"
                        items={draft.items}
                        allowNavigation={guard.allowNavigation}
                    />
                )}
                {moveDialog.dialogProps && loader.deliveryNoteId != null && (
                    <DeliveryNoteMoveDialog
                        {...moveDialog.dialogProps}
                        deliveryNoteId={loader.deliveryNoteId}
                        hasUnsavedChanges={draftState.hasUnsavedChanges}
                    />
                )}
                <RecordNavigationLinks recordName="delivery note"
                    previousPath={navigation.previousPath} nextPath={navigation.nextPath} />
            </div>

            <EmailDocumentDialog
                key={routeNumber}
                open={email.dialogOpen}
                documentName="delivery note"
                customerId={draft.customerId}
                customerName={draft.customerName}
                businessYear={loader.businessYear}
                defaultSubject={email.defaultSubject}
                defaultMessage={email.defaultMessage}
                onSend={email.sendEmail}
                onOpenChange={email.setDialogOpen}
            />
            <AlertDialog open={deletion.dialogOpen} onOpenChange={deletion.onDialogOpenChange}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Delete delivery note {routeNumber}?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This permanently deletes the saved delivery note and its line items.
                            {draftState.hasUnsavedChanges && ' Your unsaved changes will also be lost.'}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={deletion.isDeleting}>Cancel</AlertDialogCancel>
                        <Button type="button" variant="destructive" disabled={!deletion.canDelete}
                            onClick={() => { void deletion.confirmDelete() }}>
                            {deletion.isDeleting ? 'Deleting…' : 'Delete delivery note'}
                        </Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            <DeliveryNoteNumberAlert
                number={draft.deliveryNoteNumber.trim()}
                warning={save.numberWarning}
                onOpenChange={(open) => {
                    if (!open) save.setNumberWarning(null)
                }}
                onConfirm={() => { void save.confirmSave() }}
            />
            <DeliveryNoteAlert
                open={guard.blocker.state === 'blocked'}
                onOpenChange={(open) => {
                    if (!open && guard.blocker.state === 'blocked') {
                        guard.blocker.reset()
                    }
                }}
                onAction={guard.discardAndNavigate}
                actionLabel="Leave without saving"
                title="Discard unsaved changes?"
                description="This delivery note has unsaved changes."
            />
            <DeliveryNoteAlert
                open={revert.confirmingRevert}
                onOpenChange={revert.setConfirmingRevert}
                onAction={revert.performRevert}
                actionLabel="Discard and revert"
                title="Revert delivery note?"
                description="All unsaved changes will be discarded."
            />
            <DeliveryNoteAlert
                open={duplicate.confirmingDuplicate}
                onOpenChange={duplicate.setConfirmingDuplicate}
                onAction={() => { void duplicate.performDuplicate() }}
                actionLabel="Duplicate anyway"
                title="Duplicate with unsaved changes?"
                description="The duplicate will include the values currently shown."
            />
            <DeliveryNoteAlert
                open={print.confirmingPrint}
                onOpenChange={print.setConfirmingPrint}
                onAction={() => {
                    print.setConfirmingPrint(false)
                    void save.requestSave()
                }}
                actionLabel="Save delivery note"
                actionVariant="default"
                title="Save before printing?"
                description="Save first so the PDF matches the current values."
            />
            <DeliveryNoteAlert
                open={email.confirmingUnsavedEmail}
                onOpenChange={email.setConfirmingUnsavedEmail}
                onAction={email.saveBeforeEmail}
                actionLabel="Save delivery note"
                actionVariant="default"
                title="Save before sending email?"
                description="Save first so the attached PDF matches the current values."
            />
            <SaveBeforeConversionAlert documentName="delivery note" open={confirmingUnsavedConversion}
                onOpenChange={setConfirmingUnsavedConversion}
                onSave={() => { void save.requestSave() }} canSave={save.canSave && !save.isSaving} />

            <div className="grid items-start gap-6 lg:grid-cols-2">
                <CustomerInputFields
                    customerId={draft.customerId}
                    customerName={draft.customerName}
                    customerAddress={draft.customerAddress}
                    customerPostalCode={draft.customerPostalCode}
                    customerCity={draft.customerCity}
                    customerCountry={draft.customerCountry}
                    onCustomerIdChange={(value) => {
                        setField('customerId', value)
                    }}
                    onCustomerNameChange={(value) => {
                        setField('customerName', value)
                    }}
                    onCustomerAddressChange={(value) => {
                        setField('customerAddress', value)
                    }}
                    onCustomerPostalCodeChange={(value) => {
                        setField('customerPostalCode', value)
                    }}
                    onCustomerCityChange={(value) => {
                        setField('customerCity', value)
                    }}
                    onCustomerCountryChange={(value) => {
                        setField('customerCountry', value)
                    }}
                    onCustomerPaymentTermChange={() => {}}
                />
                <DeliveryNoteGeneralInformation
                    deliveryNoteNumber={draft.deliveryNoteNumber}
                    businessYear={loader.businessYear}
                    issueDate={draft.issueDate}
                    deliveryDate={draft.deliveryDate}
                    purchaseOrderNumber={draft.purchaseOrderNumber}
                    withoutAmounts={draft.withoutAmounts}
                    onNumberChange={(value) => {
                        setField('deliveryNoteNumber', value)
                    }}
                    onRefreshNumber={() => { void numberRefresh.refresh() }}
                    canRefreshNumber={numberRefresh.canRefresh}
                    isRefreshingNumber={numberRefresh.isRefreshing}
                    onIssueDateChange={(value) => {
                        setField('issueDate', value)
                    }}
                    onDeliveryDateChange={(value) => {
                        setField('deliveryDate', value)
                    }}
                    onPurchaseOrderNumberChange={(value) => {
                        setField('purchaseOrderNumber', value)
                    }}
                    onWithoutAmountsChange={(value) => {
                        setField('withoutAmounts', value)
                    }}
                />
            </div>
            <AlertDialog open={invoiceConversion.existingNumber !== null}
                onOpenChange={(open) => { if (!open) invoiceConversion.dismissConfirmation() }}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Invoice already exists</AlertDialogTitle>
                        <AlertDialogDescription>
                            Invoice {invoiceConversion.existingNumber} already exists.
                            Do you want to convert the delivery note anyway?
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={invoiceConversion.convertAnyway}>
                            Convert anyway
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            <div className="mt-8 space-y-6">
                <Field>
                    <FieldLabel htmlFor="delivery-note-introductory-text">
                        Introductory text
                    </FieldLabel>
                    <Textarea
                        id="delivery-note-introductory-text"
                        value={draft.introductoryText}
                        onChange={(event) => {
                            setField('introductoryText', event.target.value)
                        }}
                    />
                </Field>
                <Products
                    items={draft.items}
                    isLoading={loader.isLoading}
                    onItemsChange={draftState.setItems}
                    customerId={draft.customerId.trim()}
                    documentType="DELIVERY_NOTE"
                />
                <Field>
                    <FieldLabel htmlFor="delivery-note-closing-text">
                        Closing text
                    </FieldLabel>
                    <Textarea
                        id="delivery-note-closing-text"
                        value={draft.closingText}
                        onChange={(event) => {
                            setField('closingText', event.target.value)
                        }}
                    />
                </Field>
                <DeliveryNoteSummary
                    total={draftState.totalIncludingVat}
                    storedTotal={loader.warnings.includes('delivery-note-total')
                        ? loader.storedTotal
                        : null}
                />
            </div>
        </div>
    )
}
