import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import ErrorAlert from '@/components/ErrorAlert'
import WarningAlert from '@/components/WarningAlert'
import EmailDocumentDialog from '@/components/EmailDocumentDialog'
import { useDocumentConversionGuard } from '@/hooks/useDocumentConversionGuard'
import { useRecordDelete } from '@/hooks/useRecordDelete'
import {
    AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
    AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { Textarea } from '@/components/ui/textarea'
import { dateAfterDays } from '@/lib/dates'
import { sendDocumentEmail } from '@/lib/document-email'
import { toast } from '@/lib/toast'
import { deletePriceQuote } from '@/pages/price-quote-search/price-quote-search-api'
import CustomerInputFields from '../invoice/CustomerInputFields'
import Products from '../invoice/Products'
import SaveBeforeConversionAlert from '../invoice/SaveBeforeConversionAlert'
import PriceQuoteGeneralInformation from './PriceQuoteGeneralInformation'
import PriceQuoteMenu from './PriceQuoteMenu'
import PriceQuoteNumberAlert from './PriceQuoteNumberAlert'
import PriceQuoteSummary from './PriceQuoteSummary'
import UnsavedPriceQuoteAlerts from './UnsavedPriceQuoteAlerts'
import { usePriceQuoteDraft, type PriceQuoteConversionDraft } from './hooks/usePriceQuoteDraft'
import { usePriceQuoteDuplicate } from './hooks/usePriceQuoteDuplicate'
import { usePriceQuoteDueDate } from './hooks/usePriceQuoteDueDate'
import { usePriceQuoteInvoiceConversion } from './hooks/usePriceQuoteInvoiceConversion'
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts'
import { usePriceQuoteLoader } from './hooks/usePriceQuoteLoader'
import { usePriceQuoteNumberNavigation } from './hooks/usePriceQuoteNumberNavigation'
import { usePriceQuotePrint } from './hooks/usePriceQuotePrint'
import { usePriceQuoteRevert } from './hooks/usePriceQuoteRevert'
import { usePriceQuoteSave } from './hooks/usePriceQuoteSave'
import { useUnsavedPriceQuoteGuard } from './hooks/useUnsavedPriceQuoteGuard'

export default function PriceQuotePage() {
    const { quoteNumber: routeQuoteNumber } = useParams()
    const navigate = useNavigate()
    const location = useLocation()
    const state = location.state as { convertedInvoice?: PriceQuoteConversionDraft } | null
    const draftState = usePriceQuoteDraft()
    const { draft, setDraft, setField } = draftState
    const guard = useUnsavedPriceQuoteGuard(draftState.hasUnsavedChanges)
    const loader = usePriceQuoteLoader({
        routeQuoteNumber, invoiceConversion: state?.convertedInvoice,
        replaceDraft: setDraft, markClean: draftState.markClean,
        markUnsaved: draftState.markUnsaved,
        clearCleanDraft: draftState.clearCleanDraft,
        disallowNavigation: guard.disallowNavigation,
    })
    const navigation = usePriceQuoteNumberNavigation(routeQuoteNumber, navigate)
    const [emailDialogOpen, setEmailDialogOpen] = useState(false)
    const [confirmingEmail, setConfirmingEmail] = useState(false)
    const dueDate = usePriceQuoteDueDate({
        customerId: draft.customerId,
        issueDate: draft.issueDate,
        setDueDate: (value) => setField('dueDate', value),
    })
    const invoiceConversion = usePriceQuoteInvoiceConversion({
        draft, navigate, allowNavigation: guard.allowNavigation,
    })
    const save = usePriceQuoteSave({
        priceQuoteId: loader.priceQuoteId, draft, routeQuoteNumber,
        isLoading: loader.isLoading, loadError: loader.error, navigate,
        markClean: draftState.markClean, allowNavigation: guard.allowNavigation,
        reloadAfterSave: loader.reloadAfterSave,
    })
    const duplicate = usePriceQuoteDuplicate({
        priceQuoteId: loader.priceQuoteId, businessYear: loader.businessYear, draft,
        hasUnsavedChanges: draftState.hasUnsavedChanges, navigate, replaceDraft: setDraft,
        markUnsaved: draftState.markUnsaved, setPriceQuoteId: loader.setPriceQuoteId,
        setBusinessYear: loader.setBusinessYear, setRequestErrors: loader.setRequestErrors,
        preserveDuplicateDraft: loader.preserveDuplicateDraft,
        allowNavigation: guard.allowNavigation,
    })
    const { requestConversion, confirmingUnsavedConversion, setConfirmingUnsavedConversion } = useDocumentConversionGuard(
        !loader.isLoading && !loader.error && !save.isSaving && !duplicate.isDuplicating,
        loader.priceQuoteId != null && !draftState.hasUnsavedChanges,
    )
    const print = usePriceQuotePrint({
        priceQuoteId: loader.priceQuoteId, quoteNumber: draft.quoteNumber,
        hasUnsavedChanges: draftState.hasUnsavedChanges,
        isLoading: loader.isLoading, loadError: loader.error,
        isSaving: save.isSaving, isDuplicating: duplicate.isDuplicating,
        canSave: save.canSave,
    })
    const revert = usePriceQuoteRevert({
        routeQuoteNumber, hasUnsavedChanges: draftState.hasUnsavedChanges,
        isLoading: loader.isLoading, isSaving: save.isSaving,
        isDuplicating: duplicate.isDuplicating,
        clearSaveError: () => save.setSaveError(null),
        clearPrintError: () => print.setPrintError(null), reload: loader.reload,
    })
    const deletion = useRecordDelete({
        recordCode: routeQuoteNumber, recordId: loader.priceQuoteId,
        recordName: 'Price quote', searchPath: '/price-quotes/search', deleteRecord: deletePriceQuote,
        disabled: loader.isLoading || Boolean(loader.error) || save.isSaving || duplicate.isDuplicating,
        allowNavigation: guard.allowNavigation, navigate,
    })
    useKeyboardShortcuts({ onSave: save.requestSave, onPrint: print.printPriceQuote })
    const email = () => {
        if (print.canPrint) setEmailDialogOpen(true)
        else if (save.canSave) setConfirmingEmail(true)
    }
    const errors = [
        ['price-quote', 'Price quote could not be loaded', 'The price quote data could not be retrieved.', loader.error],
        ['print', 'Price quote could not be printed', 'The price quote PDF could not be prepared.', print.printError],
        ['save', 'Price quote could not be saved', 'Your changes were not saved.', save.saveError],
        ['delete', 'Price quote could not be deleted', `The request to delete price quote ${routeQuoteNumber} failed.`, deletion.error],
        ['latest', 'Latest price quote number could not be loaded', 'Price quote navigation may be unavailable.', navigation.latestPriceQuoteNumberError],
        ['next', 'Next price quote number could not be loaded', 'A number could not be assigned to the new price quote.', loader.requestErrors.nextPriceQuoteNumber],
        ['template', 'Price quote text template could not be loaded', 'The new price quote was opened without its default text.', loader.requestErrors.priceQuoteTextTemplate],
        ['year', 'Business year could not be loaded', 'The price quote business-year details are unavailable.', loader.requestErrors.businessYear],
        ['current-year', 'Current business year could not be loaded', 'The price quote could not be duplicated.', loader.requestErrors.currentBusinessYear],
        ['duplicate-number', 'Duplicate price quote number could not be loaded', 'A number could not be assigned to the duplicate.', loader.requestErrors.duplicatePriceQuoteNumber],
        ['payment-term', 'Customer payment term could not be loaded', 'The duplicate price quote validity date could not be calculated.', loader.requestErrors.customerPaymentTerm],
        ['due-date', 'Valid until date could not be recalculated', 'The customer payment term could not be loaded.', dueDate.error],
        ['convert', 'Price quote could not be converted', 'The invoice draft could not be prepared.', invoiceConversion.error],
    ] as const
    const warnings = [
        ['price-quote-total', 'Price quote total is inconsistent', 'The stored price quote total does not equal the sum of its lines.', 'Review and save the price quote to correct its total.'],
        ['price-quote-line-total', 'Price quote line total is inconsistent', 'At least one line gross amount does not equal its net amount plus VAT.', 'Review and save the price quote lines to correct their totals.'],
    ] as const
    const hasWarnings = warnings.some(([key]) => loader.warnings.includes(key))

    return <div className="max-w-6xl p-4">
        {(errors.some(([, , , error]) => error) || hasWarnings) &&
        <div className="mb-6 space-y-2">
            {errors.map(([key, title, description, error]) => error &&
                <ErrorAlert key={key} title={title} description={description} error={error} />)}
            {warnings.map(([key, title, description, warning]) => loader.warnings.includes(key) &&
                <WarningAlert key={key} title={title} description={description} warning={warning} />)}
        </div>}
        <div className="mb-6 flex items-center gap-2">
            <PriceQuoteMenu canSave={save.canSave} canPrint={print.canRequestPrint}
                canEmail={print.canRequestPrint}
                canRevert={revert.canRevert}
                canDuplicate={loader.priceQuoteId != null && !loader.isLoading && !save.isSaving}
                canDelete={deletion.canDelete}
                isSaving={save.isSaving} isDuplicating={duplicate.isDuplicating}
                onSave={() => { void save.requestSave() }} onPrint={print.printPriceQuote}
                onEmail={email}
                onConvertToInvoice={() => requestConversion(invoiceConversion.convertToInvoice)}
                onRevert={revert.requestRevert} onDuplicate={() => { void duplicate.duplicate() }}
                onDelete={deletion.requestDelete} />
            <Button type="button" variant="outline" size="icon" aria-label="Previous price quote"
                disabled={!navigation.canNavigatePrevious} onClick={navigation.navigatePrevious}>
                <ChevronLeft />
            </Button>
            <Button type="button" variant="outline" size="icon" aria-label="Next price quote"
                disabled={!navigation.canNavigateNext} onClick={navigation.navigateNext}>
                <ChevronRight />
            </Button>
        </div>
        <AlertDialog open={deletion.dialogOpen} onOpenChange={deletion.onDialogOpenChange}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>Delete price quote {routeQuoteNumber}?</AlertDialogTitle>
                    <AlertDialogDescription>
                        This permanently deletes the saved price quote and its line items.
                        {draftState.hasUnsavedChanges && ' Your unsaved changes will also be lost.'}
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel disabled={deletion.isDeleting}>Cancel</AlertDialogCancel>
                    <Button type="button" variant="destructive" disabled={!deletion.canDelete}
                        onClick={() => { void deletion.confirmDelete() }}>
                        {deletion.isDeleting ? 'Deleting…' : 'Delete price quote'}
                    </Button>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
        <EmailDocumentDialog open={emailDialogOpen} documentName="price quote"
            customerId={draft.customerId} customerName={draft.customerName}
            businessYear={loader.businessYear}
            defaultSubject={`Drevi d.o.o. - Predračun ${loader.businessYear
                ? `${draft.quoteNumber.trim()}/${loader.businessYear}` : draft.quoteNumber.trim()}`}
            defaultMessage={`Pozdravljeni,\n\nv priponki vam pošiljamo predračun ${loader.businessYear
                ? `${draft.quoteNumber.trim()}/${loader.businessYear}` : draft.quoteNumber.trim()}.\n\nLep pozdrav, Drevi d.o.o. 041 693 605`}
            onSend={async (fields) => {
                await sendDocumentEmail('price-quotes', draft.quoteNumber.trim(), fields)
                toast.add({ title: 'Price quote emailed',
                    description: `Price quote ${draft.quoteNumber.trim()} was sent to ${fields.recipient}.`,
                    type: 'success' })
            }}
            onOpenChange={setEmailDialogOpen} />
        <PriceQuoteNumberAlert quoteNumber={draft.quoteNumber.trim()} warning={save.numberWarning}
            onOpenChange={(open) => { if (!open) save.setNumberWarning(null) }}
            onConfirm={() => { void save.confirmSave() }} />
        <SaveBeforeConversionAlert documentName="price quote" open={confirmingUnsavedConversion}
            onOpenChange={setConfirmingUnsavedConversion}
            onSave={() => { void save.requestSave() }} canSave={save.canSave && !save.isSaving} />
        <UnsavedPriceQuoteAlerts isNavigationBlocked={guard.blocker.state === 'blocked'}
            isConfirmingRevert={revert.confirmingRevert} isConfirmingDuplicate={duplicate.confirmingDuplicate}
            isConfirmingPrint={print.confirmingPrint}
            isConfirmingEmail={confirmingEmail}
            onCancelNavigation={() => { if (guard.blocker.state === 'blocked') guard.blocker.reset() }}
            onDiscardAndNavigate={guard.discardAndNavigate}
            onConfirmingRevertChange={revert.setConfirmingRevert} onDiscardAndRevert={revert.performRevert}
            onConfirmingDuplicateChange={duplicate.setConfirmingDuplicate}
            onDuplicateAnyway={() => { void duplicate.performDuplicate() }}
            onConfirmingPrintChange={print.setConfirmingPrint}
            onSaveBeforePrint={() => { print.setConfirmingPrint(false); void save.requestSave() }}
            onConfirmingEmailChange={setConfirmingEmail}
            onSaveBeforeEmail={() => { setConfirmingEmail(false); void save.requestSave() }} />
        <div className="grid items-start gap-6 lg:grid-cols-2">
            <CustomerInputFields customerId={draft.customerId} customerName={draft.customerName}
                customerAddress={draft.customerAddress} customerPostalCode={draft.customerPostalCode}
                customerCity={draft.customerCity} customerCountry={draft.customerCountry}
                onCustomerIdChange={(value) => setField('customerId', value)}
                onCustomerNameChange={(value) => setField('customerName', value)}
                onCustomerAddressChange={(value) => setField('customerAddress', value)}
                onCustomerPostalCodeChange={(value) => setField('customerPostalCode', value)}
                onCustomerCityChange={(value) => setField('customerCity', value)}
                onCustomerCountryChange={(value) => setField('customerCountry', value)}
                onCustomerPaymentTermChange={(term) =>
                    setField('dueDate', dateAfterDays(draft.issueDate, term))} />
            <PriceQuoteGeneralInformation quoteNumber={draft.quoteNumber}
                businessYear={loader.businessYear} issueDate={draft.issueDate} dueDate={draft.dueDate}
                purchaseOrderNumber={draft.purchaseOrderNumber}
                onPurchaseOrderNumberChange={(value) => setField('purchaseOrderNumber', value)}
                onQuoteNumberChange={(value) => setField('quoteNumber', value)}
                onIssueDateChange={(value) => setField('issueDate', value)}
                onDueDateChange={(value) => setField('dueDate', value)}
                onRecalculateDueDate={() => { void dueDate.recalculate() }}
                canRecalculateDueDate={dueDate.canRecalculate}
                isRecalculatingDueDate={dueDate.isRecalculating} />
        </div>
        <div className="mt-8 space-y-6">
            <Field><FieldLabel htmlFor="price-quote-introductory-text">Introductory text</FieldLabel>
                <Textarea id="price-quote-introductory-text" name="introductoryText"
                    value={draft.introductoryText}
                    onChange={(event) => setField('introductoryText', event.target.value)} /></Field>
            <Products items={draft.items} isLoading={loader.isLoading}
                onItemsChange={draftState.setItems} customerId={draft.customerId.trim()}
                documentType="PRICE_QUOTE" />
            <Field><FieldLabel htmlFor="price-quote-closing-text">Closing text</FieldLabel>
                <Textarea id="price-quote-closing-text" name="closingText" value={draft.closingText}
                    onChange={(event) => setField('closingText', event.target.value)} /></Field>
            <PriceQuoteSummary total={draftState.totalIncludingVat}
                storedTotal={loader.warnings.includes('price-quote-total') ? loader.storedTotal : null} />
        </div>
    </div>
}
