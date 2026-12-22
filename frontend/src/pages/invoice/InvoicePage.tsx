import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import ErrorAlert from '@/components/ErrorAlert'
import WarningAlert from '@/components/WarningAlert'
import EmailDocumentDialog from '@/components/EmailDocumentDialog'
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
    AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button, buttonVariants } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { dateAfterDays } from '@/lib/dates'
import { sendDocumentEmail } from '@/lib/document-email'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import GoodsReceiptConversionDialog from '../goods-receipt/GoodsReceiptConversionDialog'
import CustomerInputFields from './CustomerInputFields'
import GeneralInformationInput from './GeneralInformationInput'
import { useInvoiceNumberRefresh } from './hooks/useInvoiceNumberRefresh'
import InvoiceNumberAlert from './InvoiceNumberAlert'
import InvoiceMenu from './InvoiceMenu'
import InvoiceSummary from './InvoiceSummary'
import PaidInvoiceEmailAlert from './PaidInvoiceEmailAlert'
import Products from './Products'
import SaveBeforeConversionAlert from './SaveBeforeConversionAlert'
import UnsavedInvoiceAlerts from './UnsavedInvoiceAlerts'
import TaxConfirmationAlert from './TaxConfirmationAlert'
import { useInvoiceBankStatementConversion } from './hooks/useInvoiceBankStatementConversion'
import { useInvoiceCreditNoteConversion } from './hooks/useInvoiceCreditNoteConversion'
import { useDocumentConversionGuard } from '@/hooks/useDocumentConversionGuard'
import { useRecordDelete } from '@/hooks/useRecordDelete'
import { useInvoiceDeliveryNoteConversion } from './hooks/useInvoiceDeliveryNoteConversion'
import { useInvoiceDraft } from './hooks/useInvoiceDraft'
import { useInvoiceDuplicate } from './hooks/useInvoiceDuplicate'
import { useInvoiceDueDate } from './hooks/useInvoiceDueDate'
import { useInvoiceEmail } from './hooks/useInvoiceEmail'
import { useInvoiceHalcomExport } from './hooks/useInvoiceHalcomExport'
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts'
import { useInvoiceLoader } from './hooks/useInvoiceLoader'
import { useInvoiceNumberNavigation } from './hooks/useInvoiceNumberNavigation'
import { useInvoicePriceQuoteConversion } from './hooks/useInvoicePriceQuoteConversion'
import { useInvoicePrint } from './hooks/useInvoicePrint'
import { useInvoiceRevert } from './hooks/useInvoiceRevert'
import { useInvoiceSave } from './hooks/useInvoiceSave'
import { useInvoiceXmlExport } from './hooks/useInvoiceXmlExport'
import { useInvoiceTaxConfirmation } from './hooks/useInvoiceTaxConfirmation'
import { useSavedInvoiceActions } from './hooks/useSavedInvoiceActions'
import { useUnsavedInvoiceGuard } from './hooks/useUnsavedInvoiceGuard'
import { postDeleteInvoice } from './invoice-api'

const invoiceNavigationLinkClassName = cn(buttonVariants({ variant: 'outline', size: 'icon' }))

function InvoicePage() {
    const [goodsReceiptDialogOpen, setGoodsReceiptDialogOpen] = useState(false)
    const { invoiceNumber: routeInvoiceNumber } = useParams()
    const navigate = useNavigate()
    const draftState = useInvoiceDraft()
    const { draft, setDraft, setField } = draftState
    const guard = useUnsavedInvoiceGuard(draftState.hasUnsavedChanges)
    const loader = useInvoiceLoader({
        routeInvoiceNumber, replaceDraft: setDraft, markClean: draftState.markClean,
        clearCleanDraft: draftState.clearCleanDraft, disallowNavigation: guard.disallowNavigation,
    })
    const navigation = useInvoiceNumberNavigation(routeInvoiceNumber)
    const dueDate = useInvoiceDueDate({
        customerId: draft.customerId,
        invoiceDate: draft.invoiceDate,
        setDueDate: (value) => setField('dueDate', value),
    })
    const deliveryNoteConversion = useInvoiceDeliveryNoteConversion({
        draft, navigate, allowNavigation: guard.allowNavigation,
    })
    const creditNoteConversion = useInvoiceCreditNoteConversion({
        draft, navigate, allowNavigation: guard.allowNavigation,
    })
    const priceQuoteConversion = useInvoicePriceQuoteConversion({
        draft, navigate, allowNavigation: guard.allowNavigation,
    })
    const bankStatementConversion = useInvoiceBankStatementConversion({
        draft, total: draftState.totalIncludingVat, navigate, allowNavigation: guard.allowNavigation,
    })

    const taxConfirmation = useInvoiceTaxConfirmation({
        invoiceNumber: draft.invoiceNumber,
        onConfirmed: loader.setTaxConfirmation,
    })
    const save = useInvoiceSave({
        invoiceId: loader.invoiceId, draft, routeInvoiceNumber,
        isLoading: loader.isLoading, isTaxConfirming: taxConfirmation.isConfirming, loadError: loader.error, navigate,
        markClean: draftState.markClean, allowNavigation: guard.allowNavigation,
        markClosingTextClean: draftState.markClosingTextClean,
        reloadAfterSave: loader.reloadAfterSave,
    })
    const duplicate = useInvoiceDuplicate({
        invoiceId: loader.invoiceId, businessYear: loader.businessYear, draft,
        hasUnsavedChanges: draftState.hasUnsavedChanges, navigate, replaceDraft: setDraft,
        markUnsaved: draftState.markUnsaved, setInvoiceId: loader.setInvoiceId,
        setBusinessYear: loader.setBusinessYear, setRequestErrors: loader.setRequestErrors,
        preserveDuplicateDraft: loader.preserveDuplicateDraft, allowNavigation: guard.allowNavigation,
    })
    const { isInvoiceReady, canRequestSavedInvoiceAction, canUseSavedInvoice } = useSavedInvoiceActions({
        invoiceNumber: draft.invoiceNumber,
        invoiceId: loader.invoiceId,
        hasUnsavedChanges: draftState.hasUnsavedChanges,
        isLoading: loader.isLoading,
        loadError: loader.error,
        isSaving: save.isSaving,
        isDuplicating: duplicate.isDuplicating,
    })
    const deletion = useRecordDelete({
        recordCode: routeInvoiceNumber, recordId: loader.invoiceId,
        recordName: 'Invoice', searchPath: '/invoices/search', deleteRecord: postDeleteInvoice,
        disabled: loader.isLoading || Boolean(loader.error) || Boolean(loader.taxConfirmation) ||
            save.isSaving || duplicate.isDuplicating || taxConfirmation.isConfirming,
        allowNavigation: guard.allowNavigation, navigate,
    })

    const { requestConversion, confirmingUnsavedConversion, setConfirmingUnsavedConversion } =
        useDocumentConversionGuard(isInvoiceReady, canUseSavedInvoice)
    const print = useInvoicePrint({
        invoiceNumber: draft.invoiceNumber,
        canPrint: canUseSavedInvoice,
        canSave: save.canSave,
    })
    const email = useInvoiceEmail({
        canEmail: canUseSavedInvoice,
        canSave: save.canSave,
        total: draftState.totalIncludingVat,
        paidAmount: draft.paidAmount,
    })
    const xmlExport = useInvoiceXmlExport({
        invoiceNumber: draft.invoiceNumber,
        canExport: canUseSavedInvoice, canSave: save.canSave,
    })
    const halcomExport = useInvoiceHalcomExport({
        invoiceNumber: draft.invoiceNumber,
        canExport: canUseSavedInvoice, canSave: save.canSave,
    })
    const revert = useInvoiceRevert({
        routeInvoiceNumber, hasUnsavedChanges: draftState.hasUnsavedChanges,
        isLoading: loader.isLoading, isSaving: save.isSaving,
        isDuplicating: duplicate.isDuplicating,
        clearSaveError: () => save.setSaveError(null),
        clearPrintError: () => print.setPrintError(null), reload: loader.reload,
    })
    useKeyboardShortcuts({ onSave: save.requestSave, onPrint: print.printInvoice })
    const numberRefresh = useInvoiceNumberRefresh({
        invoiceNumber: draft.invoiceNumber,
        disabled: loader.hasCreditNotes || loader.isLoading || Boolean(loader.error) || save.isSaving || duplicate.isDuplicating,
        setDraft,
        setRequestErrors: loader.setRequestErrors,
    })
    const errors = [
        ['invoice', 'Invoice could not be loaded', 'The invoice data could not be retrieved.', loader.error],
        ['print', 'Invoice could not be printed', 'The invoice PDF could not be prepared.', print.printError],
        ['xml', 'Invoice XML could not be exported', 'The invoice XML could not be prepared.', xmlExport.exportError],
        ['halcom', 'Halcom package could not be exported', 'The invoice package could not be prepared.', halcomExport.exportError],
        ['save', 'Invoice could not be saved', 'Your changes were not saved.', save.saveError],
        ['delete', 'Invoice could not be deleted', `The request to delete invoice ${routeInvoiceNumber} failed.`, deletion.error],
        ['latest', 'Latest invoice number could not be loaded', 'Invoice navigation may be unavailable.', navigation.latestInvoiceNumberError],
        ['next', 'Next invoice number could not be loaded', 'The next number could not be assigned to the invoice.', loader.requestErrors.nextInvoiceNumber],
        ['template', 'Invoice text template could not be loaded', 'The new invoice was opened without its default text.', loader.requestErrors.invoiceTextTemplate],
        ['year', 'Business year could not be loaded', 'The invoice business-year details are unavailable.', loader.requestErrors.businessYear],
        ['current-year', 'Current business year could not be loaded', 'The invoice could not be duplicated.', loader.requestErrors.currentBusinessYear],
        ['duplicate-number', 'Duplicate invoice number could not be loaded', 'A number could not be assigned to the duplicate.', loader.requestErrors.duplicateInvoiceNumber],
        ['payment-term', 'Customer payment term could not be loaded', 'The duplicate invoice due date could not be calculated.', loader.requestErrors.customerPaymentTerm],
        ['due-date', 'Due date could not be recalculated', 'The customer payment term could not be loaded.', dueDate.error],
        ['tax-confirmation', 'Invoice could not be tax confirmed', 'The invoice was not confirmed by FURS.', taxConfirmation.error],
        ['convert', 'Invoice could not be converted', 'The delivery note draft could not be prepared.', deliveryNoteConversion.error],
        ['convert-price-quote', 'Invoice could not be converted', 'The price quote draft could not be prepared.', priceQuoteConversion.error],
        ['convert-bank-statement', 'Invoice could not be converted', 'The bank statement draft could not be prepared.', bankStatementConversion.error],
        [
            'convert-credit-note',
            'Invoice could not be converted',
            'The credit note draft could not be prepared.',
            creditNoteConversion.error,
        ],
    ] as const
    const warnings = [
        ['invoice-total', 'Invoice total is inconsistent', 'The stored invoice total does not equal the sum of its lines.', 'Review and save the invoice to correct its total.'],
        ['invoice-line-total', 'Invoice line total is inconsistent', 'At least one line gross amount does not equal its net amount plus VAT.', 'Review and save the invoice lines to correct their totals.'],
    ] as const
    const warningKeys = [
        ...loader.warnings,
    ]
    const hasWarnings = warnings.some(([key]) => warningKeys.includes(key))

    return <div className="max-w-6xl p-4">
        {(errors.some(([, , , error]) => error) || hasWarnings) &&
        <div className="mb-6 space-y-2">
            {errors.map(([key, title, description, error]) => error &&
                <ErrorAlert key={key} title={title} description={description} error={error} />)}
            {warnings.map(([key, title, description, warning]) => warningKeys.includes(key) &&
                <WarningAlert key={key} title={title} description={description} warning={warning} />)}
        </div>}
        <div className="mb-6 flex items-center gap-2">
            <InvoiceMenu canSave={save.canSave} canSaveClosingText={save.canSaveClosingText}
                canPrint={canRequestSavedInvoiceAction} canEmail={canRequestSavedInvoiceAction}
                canExportXml={canRequestSavedInvoiceAction} isExportingXml={xmlExport.isExporting}
                isExportingHalcom={halcomExport.isExporting}
                canTaxConfirm={canRequestSavedInvoiceAction} isTaxConfirming={taxConfirmation.isConfirming}
                canRevert={revert.canRevert}
                canDuplicate={loader.invoiceId != null && !loader.isLoading && !save.isSaving}
                canDelete={deletion.canDelete}
                isSaving={save.isSaving} isDuplicating={duplicate.isDuplicating}
                onSave={() => { void save.requestSave() }} onPrint={print.printInvoice}
                onSaveClosingText={() => { void save.requestSaveClosingText() }}
                onEmail={email.requestEmail} onRevert={revert.requestRevert}
                onExportXml={() => { void xmlExport.exportXml() }}
                onExportHalcom={() => { void halcomExport.exportHalcom() }}
                onTaxConfirm={() => taxConfirmation.request({ canConfirm: canUseSavedInvoice, canSave: save.canSave })}
                onConvertToDeliveryNote={() => requestConversion(deliveryNoteConversion.convertToDeliveryNote)}
                onConvertToCreditNote={() => requestConversion(creditNoteConversion.convertToCreditNote)}
                onConvertToGoodsReceipt={() => requestConversion(() => setGoodsReceiptDialogOpen(true))}
                onConvertToPriceQuote={() => requestConversion(priceQuoteConversion.convertToPriceQuote)}
                onConvertToBankStatement={() => requestConversion(bankStatementConversion.convertToBankStatement)}
                onDuplicate={() => { void duplicate.duplicate() }}
                onDelete={deletion.requestDelete} />
            {navigation.previousInvoicePath ? (
                <Link to={navigation.previousInvoicePath} className={invoiceNavigationLinkClassName}
                    aria-label="Previous invoice"><ChevronLeft /></Link>
            ) : (
                <Button type="button" variant="outline" size="icon" aria-label="Previous invoice" disabled><ChevronLeft /></Button>
            )}
            {navigation.nextInvoicePath ? (
                <Link to={navigation.nextInvoicePath} className={invoiceNavigationLinkClassName}
                    aria-label="Next invoice"><ChevronRight /></Link>
            ) : (
                <Button type="button" variant="outline" size="icon" aria-label="Next invoice" disabled><ChevronRight /></Button>
            )}
        </div>
        <AlertDialog open={deletion.dialogOpen} onOpenChange={deletion.onDialogOpenChange}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>Delete invoice {routeInvoiceNumber}?</AlertDialogTitle>
                    <AlertDialogDescription>
                        This permanently deletes the saved invoice and its line items.
                        {draftState.hasUnsavedChanges && ' Your unsaved changes will also be lost.'}
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel disabled={deletion.isDeleting}>Cancel</AlertDialogCancel>
                    <Button type="button" variant="destructive" disabled={!deletion.canDelete}
                        onClick={() => { void deletion.confirmDelete() }}>
                        {deletion.isDeleting ? 'Deleting…' : 'Delete invoice'}
                    </Button>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
        {goodsReceiptDialogOpen && (
            <GoodsReceiptConversionDialog
                source="Invoice"
                conversionDate={draft.serviceDate ?? draft.invoiceDate}
                items={draft.invoiceItems}
                onClose={() => setGoodsReceiptDialogOpen(false)}
                allowNavigation={guard.allowNavigation}
            />
        )}
        <EmailDocumentDialog open={email.dialogOpen} documentName="invoice"
            customerId={draft.customerId} customerName={draft.customerName}
            businessYear={loader.businessYear}
            defaultSubject={`Drevi d.o.o. - Račun ${loader.businessYear
                ? `${draft.invoiceNumber.trim()}/${loader.businessYear}` : draft.invoiceNumber.trim()}`}
            defaultMessage={`Pozdravljeni,\n\nv priponki vam pošiljamo račun ${loader.businessYear
                ? `${draft.invoiceNumber.trim()}/${loader.businessYear}` : draft.invoiceNumber.trim()}.\n\nLep pozdrav, Drevi d.o.o. 041 693 605`}
            onSend={async (fields) => {
                await sendDocumentEmail('invoices', draft.invoiceNumber.trim(), fields)
                toast.add({ title: 'Invoice emailed',
                    description: `Invoice ${draft.invoiceNumber.trim()} was sent to ${fields.recipient}.`,
                    type: 'success' })
            }}
            onOpenChange={email.setDialogOpen} />
        <PaidInvoiceEmailAlert open={email.confirmingPaidInvoiceEmail}
            onOpenChange={email.setConfirmingPaidInvoiceEmail}
            onConfirm={email.confirmPaidInvoiceEmail} />
        <TaxConfirmationAlert open={taxConfirmation.dialogOpen} pending={taxConfirmation.isConfirming}
            alreadyConfirmed={loader.taxConfirmation != null}
            onOpenChange={taxConfirmation.setDialogOpen}
            onConfirm={() => { if (canUseSavedInvoice) void taxConfirmation.confirm() }} />
        <AlertDialog open={deliveryNoteConversion.existingNumber !== null}
            onOpenChange={(open) => { if (!open) deliveryNoteConversion.dismissConfirmation() }}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>Delivery note already exists</AlertDialogTitle>
                    <AlertDialogDescription>
                        Delivery note {deliveryNoteConversion.existingNumber} already exists.
                        Do you want to convert the invoice anyway?
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={deliveryNoteConversion.convertAnyway}>
                        Convert anyway
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
        <InvoiceNumberAlert invoiceNumber={draft.invoiceNumber.trim()} warning={save.invoiceNumberWarning}
            onOpenChange={(open) => { if (!open) save.setInvoiceNumberWarning(null) }}
            onConfirm={() => { void save.confirmSave() }} />
        <SaveBeforeConversionAlert documentName="invoice" open={confirmingUnsavedConversion}
            onOpenChange={setConfirmingUnsavedConversion}
            onSave={() => { void save.requestSave() }} canSave={save.canSave && !save.isSaving} />
        <UnsavedInvoiceAlerts isNavigationBlocked={guard.blocker.state === 'blocked'}
            isConfirmingRevert={revert.confirmingRevert} isConfirmingDuplicate={duplicate.confirmingDuplicate}
            isConfirmingPrint={print.confirmingPrint}
            isConfirmingEmail={email.confirmingUnsavedEmail}
            isConfirmingXmlExport={xmlExport.confirmingExport}
            isConfirmingHalcomExport={halcomExport.confirmingExport}
            isConfirmingTaxConfirmation={taxConfirmation.confirmingUnsavedTaxConfirmation}
            onCancelNavigation={() => { if (guard.blocker.state === 'blocked') guard.blocker.reset() }}
            onDiscardAndNavigate={guard.discardAndNavigate}
            onConfirmingRevertChange={revert.setConfirmingRevert} onDiscardAndRevert={revert.performRevert}
            onConfirmingDuplicateChange={duplicate.setConfirmingDuplicate}
            onDuplicateAnyway={() => { void duplicate.performDuplicate() }}
            onConfirmingPrintChange={print.setConfirmingPrint}
            onSaveBeforePrint={() => { print.setConfirmingPrint(false); void save.requestSave() }}
            onConfirmingEmailChange={email.setConfirmingUnsavedEmail}
            onSaveBeforeEmail={() => {
                email.setConfirmingUnsavedEmail(false); void save.requestSave()
            }}
            onConfirmingXmlExportChange={xmlExport.setConfirmingExport}
            onSaveBeforeXmlExport={() => {
                xmlExport.setConfirmingExport(false); void save.requestSave()
            }}
            onConfirmingHalcomExportChange={halcomExport.setConfirmingExport}
            onSaveBeforeHalcomExport={() => {
                halcomExport.setConfirmingExport(false); void save.requestSave()
            }}
            onConfirmingTaxConfirmationChange={taxConfirmation.setConfirmingUnsavedTaxConfirmation}
            onSaveBeforeTaxConfirmation={() => {
                taxConfirmation.setConfirmingUnsavedTaxConfirmation(false); void save.requestSave()
            }} />
        <div className="grid items-start gap-6 lg:grid-cols-2">
            <CustomerInputFields customerId={draft.customerId} customerName={draft.customerName}
                customerAddress={draft.customerAddress} customerPostalCode={draft.customerPostalCode}
                customerCity={draft.customerCity} customerCountry={draft.customerCountry}
                onCustomerIdChange={(v) => setField('customerId', v)}
                onCustomerNameChange={(v) => setField('customerName', v)}
                onCustomerAddressChange={(v) => setField('customerAddress', v)}
                onCustomerPostalCodeChange={(v) => setField('customerPostalCode', v)}
                onCustomerCityChange={(v) => setField('customerCity', v)}
                onCustomerCountryChange={(v) => setField('customerCountry', v)}
                onCustomerPaymentTermChange={(term) => setField('dueDate', dateAfterDays(draft.invoiceDate, term))} />
            <GeneralInformationInput invoiceNumber={draft.invoiceNumber} businessYear={loader.businessYear}
                invoiceNumberDisabled={loader.hasCreditNotes}
                invoiceDate={draft.invoiceDate} dueDate={draft.dueDate} serviceDate={draft.serviceDate}
                purchaseOrderNumber={draft.purchaseOrderNumber}
                onInvoiceNumberChange={(v) => setField('invoiceNumber', v)}
                onRefreshNumber={() => { void numberRefresh.refresh() }}
                canRefreshNumber={numberRefresh.canRefresh}
                isRefreshingNumber={numberRefresh.isRefreshing}
                onInvoiceDateChange={(v) => setField('invoiceDate', v)}
                onDueDateChange={(v) => setField('dueDate', v)}
                onRecalculateDueDate={() => { void dueDate.recalculate() }}
                canRecalculateDueDate={dueDate.canRecalculate}
                isRecalculatingDueDate={dueDate.isRecalculating}
                onServiceDateChange={(v) => setField('serviceDate', v)}
                onPurchaseOrderNumberChange={(v) => setField('purchaseOrderNumber', v)} />
        </div>
        <div className="mt-8 space-y-6">
            <Field className="lg:w-[calc(50%-0.75rem)]">
                <FieldLabel htmlFor="delivery-note-number">Delivery note number</FieldLabel>
                <Input id="delivery-note-number" name="deliveryNoteNumber"
                    value={draft.deliveryNoteNumber}
                    onChange={(event) => setField('deliveryNoteNumber', event.target.value)} />
            </Field>
            <Field><FieldLabel htmlFor="introductory-text">Introductory text</FieldLabel>
                <Textarea id="introductory-text" name="introductoryText" value={draft.introductoryText}
                    onChange={(e) => setField('introductoryText', e.target.value)} /></Field>
            <Products items={draft.invoiceItems} isLoading={loader.isLoading}
                customerId={draft.customerId.trim()} onItemsChange={draftState.setItems} />
            <Field><FieldLabel htmlFor="closing-text">Closing text</FieldLabel>
                <Textarea id="closing-text" name="closingText" value={draft.closingText}
                    onChange={(e) => setField('closingText', e.target.value)} /></Field>
            <InvoiceSummary total={draftState.totalIncludingVat}
                storedTotal={warningKeys.includes('invoice-total') ? loader.storedTotal : null}
                creditedAmount={loader.invoiceId == null || loader.isLoading ? 0 : loader.creditedAmount}
                paidAmount={draft.paidAmount}
                paymentDate={draft.paymentDate}
                zoi={loader.taxConfirmation?.zoi} eor={loader.taxConfirmation?.eor} />
        </div>
    </div>
}

export default InvoicePage
