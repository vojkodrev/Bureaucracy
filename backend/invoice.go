package main

import (
	"time"

	"bureaucracy/backend/lib"
)

func summarizeInvoicesByCustomer(invoicePage *InvoicePage, now time.Time) *InvoiceCustomerSummaryPage {
	summaryPage := &InvoiceCustomerSummaryPage{
		CustomerSummaries: make([]*InvoiceCustomerSummary, 0),
		TotalCount:        invoicePage.TotalCount,
		Page:              invoicePage.Page,
		PageSize:          invoicePage.PageSize,
		TotalPages:        invoicePage.TotalPages,
	}

	for _, invoice := range invoicePage.Invoices {
		if invoice == nil {
			continue
		}
		var summary *InvoiceCustomerSummary
		if len(summaryPage.CustomerSummaries) > 0 {
			candidate := summaryPage.CustomerSummaries[len(summaryPage.CustomerSummaries)-1]
			if optionalStringEqual(candidate.CustomerCode, invoice.CustomerCode) &&
				optionalStringEqual(candidate.CustomerName, invoice.CustomerName) {
				summary = candidate
			}
		}
		if summary == nil {
			summary = &InvoiceCustomerSummary{
				CustomerCode: invoice.CustomerCode,
				CustomerName: invoice.CustomerName,
				Invoices:     make([]*Invoice, 0),
			}
			summaryPage.CustomerSummaries = append(summaryPage.CustomerSummaries, summary)
		}

		summary.Invoices = append(summary.Invoices, invoice)
		paid, outstanding := invoicePaymentAmounts(invoice)
		summary.TotalInvoiced += float64OrZero(invoice.Amount)
		summary.TotalPaid += paid
		summary.TotalOutstanding += outstanding
		if invoiceDueDatePassed(invoice, now) {
			summary.TotalOverdue += outstanding
		}
	}

	return summaryPage
}

func effectiveInvoiceDueDate(invoice *Invoice) *time.Time {
	if invoice == nil {
		return nil
	}
	if invoice.DueDate != nil {
		return invoice.DueDate
	}
	return invoice.IssueDate
}

func invoiceAmountAfterCredits(invoice *Invoice) float64 {
	if invoice == nil {
		return 0
	}
	return max(0, lib.RoundCurrency(float64OrZero(invoice.Amount)+invoice.CreditedAmount))
}

func invoicePaymentAmounts(invoice *Invoice) (paid float64, outstanding float64) {
	amount := invoiceAmountAfterCredits(invoice)
	paid = min(amount, max(0, lib.RoundCurrency(float64OrZero(invoice.PaidAmount))))
	return paid, lib.RoundCurrency(amount - paid)
}

func invoiceDueDatePassed(invoice *Invoice, now time.Time) bool {
	dueDate := effectiveInvoiceDueDate(invoice)
	return dueDate != nil && dueDate.Format(time.DateOnly) < now.Format(time.DateOnly)
}

func optionalStringEqual(left *string, right *string) bool {
	return lib.StringOrEmpty(left) == lib.StringOrEmpty(right)
}
