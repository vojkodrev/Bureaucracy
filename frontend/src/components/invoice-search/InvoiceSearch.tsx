import EmailDocumentDialog from '@/components/EmailDocumentDialog'
import { ComponentMode } from '@/lib/component-mode'
import { optionalFilter } from '@/lib/filters'
import type { Invoice, InvoiceCustomerSummary } from '@/lib/invoice-types'
import { useInvoiceSearchPrint } from './hooks/useInvoiceSearchPrint'
import { useInvoiceRemindersEmail } from './hooks/useInvoiceRemindersEmail'
import { useInvoiceSearchResults } from './hooks/useInvoiceSearchResults'
import { useInvoiceSearchSelection } from './hooks/useInvoiceSearchSelection'
import { useInvoiceSearchState } from './hooks/useInvoiceSearchState'
import InvoiceSearchErrors from './InvoiceSearchErrors'
import InvoiceSearchForm from './InvoiceSearchForm'
import InvoiceSearchMenu from './InvoiceSearchMenu'
import InvoiceSearchResults from './InvoiceSearchResults'
import InvoiceSearchResultsByCustomer from './InvoiceSearchResultsByCustomer'
import InvoiceSearchSummary from './InvoiceSearchSummary'
import MissingInvoiceNumbersAlert from './MissingInvoiceNumbersAlert'
import UnavailableRemindersAlert from './UnavailableRemindersAlert'
import type { PaymentStatus } from './types'

type InvoiceSearchProps = {
    mode: ComponentMode
    onInvoiceSelect?: (invoice: Invoice) => void
    defaultPaymentStatus?: PaymentStatus
    defaultProductCode?: string
    showSearchFields?: boolean
    showSummary?: boolean
}

function InvoiceSearch({
    mode,
    onInvoiceSelect,
    defaultPaymentStatus,
    defaultProductCode,
    showSearchFields = true,
    showSummary = true,
}: InvoiceSearchProps) {
    const searchState = useInvoiceSearchState(mode, defaultPaymentStatus, defaultProductCode)
    const { search, searchKey } = searchState
    const { invoicePage, customerSummaryPage, invoices, isLoading, error } = useInvoiceSearchResults(
        search,
        searchKey,
    )
    const showMissingInvoiceNumbers = mode === ComponentMode.Page
        && search.paymentStatus === 'all'
        && search.resultsView === 'invoiceList'
        && ![search.customerId, search.customerName, search.productCode, search.productName]
            .some(optionalFilter)
        && !isLoading
        && !error
    const { selectedInvoiceNumber, selectInvoice, clearSelection } =
        useInvoiceSearchSelection(onInvoiceSelect)
    const print = useInvoiceSearchPrint({
        search,
        hasResults: invoices.length > 0,
        isLoading,
        hasError: Boolean(error),
        customerSummaryCount: customerSummaryPage?.customerSummaries.length ?? 0,
        keyboardShortcutEnabled: mode === ComponentMode.Page,
    })
    const remindersEmail = useInvoiceRemindersEmail(
        search,
        customerSummaryPage,
        print.canPrintReminders,
        print.showEmailRemindersUnavailable,
    )

    function customerReminderSearch(customer: InvoiceCustomerSummary) {
        return {
            ...search,
            customerId: customer.customerCode ?? '',
            customerName: customer.customerCode ? '' : customer.customerName ?? '',
            reminderCustomerCode: customer.customerCode ?? undefined,
            reminderCustomerName: customer.customerCode ? undefined : customer.customerName ?? undefined,
        }
    }

    function clearSearchAndSelection() {
        clearSelection()
        searchState.clearSearch()
    }

    return (
        <div className="p-4">
            <InvoiceSearchErrors printError={print.printError} searchError={error} />
            {showMissingInvoiceNumbers && (
                <MissingInvoiceNumbersAlert invoices={invoices} />
            )}
            {mode === ComponentMode.Page && (
                <InvoiceSearchMenu
                    reportDisabled={!print.canPrint}
                    onPrintReport={print.printReport}
                    onPrintReminders={() => print.printReminders()}
                    onEmailReminders={remindersEmail.openDialog}
                />
            )}
            <UnavailableRemindersAlert
                action={print.unavailableRemindersAction}
                description={print.unavailableRemindersDescription}
                onOpenChange={(open) => { if (!open) print.closeUnavailableRemindersAlert() }}
            />
            <EmailDocumentDialog
                open={remindersEmail.dialogOpen}
                documentName="reminders"
                customerId={remindersEmail.customerId}
                customerName={remindersEmail.customerName}
                businessYear={remindersEmail.businessYear}
                defaultSubject="Drevi d.o.o. - Opomin"
                defaultMessage={'Pozdravljeni,\n\nv priponki vam pošiljamo opomin za zapadle neporavnane račune.\n\nLep pozdrav, Drevi d.o.o. 041 693 605'}
                onSend={remindersEmail.sendReminders}
                onOpenChange={remindersEmail.setDialogOpen}
            />
            {showSearchFields && (
                <InvoiceSearchForm
                    key={searchKey}
                    search={search}
                    showResultsView={mode === ComponentMode.Page}
                    isLoading={isLoading}
                    onSubmit={searchState.updateSearch}
                    onReset={clearSearchAndSelection}
                />
            )}
            {!error && search.resultsView === 'invoiceList' && (
                <InvoiceSearchResults
                    invoicePage={invoicePage}
                    invoices={invoices}
                    isLoading={isLoading}
                    mode={mode}
                    search={search}
                    showSearchFields={showSearchFields}
                    selectedInvoiceNumber={selectedInvoiceNumber}
                    onInvoiceSelect={selectInvoice}
                    onPageChange={(page) => searchState.changePage(page, invoicePage?.pageSize)}
                    onPageSizeChange={searchState.changePageSize}
                    onSort={searchState.changeSort}
                />
            )}
            {!error && search.resultsView === 'customer' && (
                <InvoiceSearchResultsByCustomer
                    summaryPage={customerSummaryPage}
                    onPrintReminders={(customer) => print.printReminders(customerReminderSearch(customer))}
                    onEmailReminders={(customer) => remindersEmail.openCustomerDialog(customer, customerReminderSearch(customer))}
                    isLoading={isLoading}
                    mode={mode}
                    selectedInvoiceNumber={selectedInvoiceNumber}
                    onInvoiceSelect={selectInvoice}
                    onPageChange={(page) => searchState.changePage(
                        page,
                        customerSummaryPage?.pageSize,
                    )}
                    onPageSizeChange={searchState.changePageSize}
                    paymentStatus={search.paymentStatus}
                />
            )}
            {!error && showSummary && (
                <InvoiceSearchSummary invoices={invoices} paymentStatus={search.paymentStatus} />
            )}
        </div>
    )
}

export default InvoiceSearch
