package main

import (
	"bytes"
	"context"
	_ "embed"
	"encoding/base64"
	"fmt"
	"html/template"
	"sort"
	"strings"
	"time"
)

type invoiceReminderDocument struct {
	CustomerName string
	Header       documentPrintHeader
	BusinessYear int
	GeneratedAt  string
	Invoices     []invoiceReminderRow
	Total        string
}

type invoiceReminderRow struct {
	InvoiceNumber string
	IssueDate     string
	DueDate       string
	Amount        string
	InvoiceAmount string
	CreditAmount  string
	HasCredits    bool
}

//go:embed print/invoice-reminder/template.html
var invoiceReminderHTMLTemplate string

//go:embed print/invoice-reminder/template.css
var invoiceReminderCSSTemplate string

//go:embed print/invoice/signature.webp
var invoiceReminderSignature []byte

//go:embed print/invoice/logo.webp
var invoiceReminderLogo []byte

type InvoiceReminderGenerator struct {
	template    *template.Template
	pdfRenderer *HTMLPDFRenderer
}

func NewInvoiceReminderGenerator(pdfRenderer *HTMLPDFRenderer) (*InvoiceReminderGenerator, error) {
	tmpl, err := template.New("invoice-reminder").Parse(documentHeaderHTMLTemplate + invoiceReminderHTMLTemplate)
	if err != nil {
		return nil, fmt.Errorf("parse invoice reminder print template: %w", err)
	}
	return &InvoiceReminderGenerator{template: tmpl, pdfRenderer: pdfRenderer}, nil
}

func (generator *InvoiceReminderGenerator) Generate(ctx context.Context, invoicePage *InvoicePage, businessYear int) ([]byte, error) {
	if invoicePage == nil {
		return nil, fmt.Errorf("invoice page is required")
	}
	now := time.Now()
	grouped := make(map[string][]*Invoice)
	for _, invoice := range invoicePage.Invoices {
		if !invoiceDueDatePassed(invoice, now) {
			continue
		}
		_, outstanding := invoicePaymentAmounts(invoice)
		if outstanding == 0 {
			continue
		}
		key := trimmedString(invoice.CustomerCode) + "\x00" + trimmedString(invoice.CustomerName)
		grouped[key] = append(grouped[key], invoice)
	}
	keys := make([]string, 0, len(grouped))
	for key := range grouped {
		keys = append(keys, key)
	}
	sort.Strings(keys)
	documents := make([]invoiceReminderDocument, 0, len(keys))
	for _, key := range keys {
		invoices := grouped[key]
		first := invoices[0]
		rows := make([]invoiceReminderRow, 0, len(invoices))
		var total float64
		for _, invoice := range invoices {
			_, outstanding := invoicePaymentAmounts(invoice)
			total += outstanding
			rows = append(rows, invoiceReminderRow{
				InvoiceNumber: invoice.InvoiceNumber + "/" + fmt.Sprint(businessYear),
				IssueDate:     formatDocumentDate(invoice.IssueDate), DueDate: formatDocumentDate(effectiveInvoiceDueDate(invoice)),
				Amount:        formatMoneyAmount(outstanding),
				InvoiceAmount: formatMoneyAmount(float64OrZero(invoice.Amount)),
				CreditAmount:  formatMoneyAmount(invoice.CreditedAmount),
				HasCredits:    invoice.CreditedAmount != 0,
			})
		}
		documents = append(documents, invoiceReminderDocument{
			CustomerName: trimmedString(first.CustomerName),
			Header: documentPrintHeader{
				Customer: invoicePrintCustomer{Name: trimmedString(first.CustomerName), Address: trimmedString(first.CustomerAddress), Location: customerLocation(first.CustomerPostalCode, first.CustomerCity)},
				Logo:     template.URL("data:image/webp;base64," + base64.StdEncoding.EncodeToString(invoiceReminderLogo)),
			},
			BusinessYear: businessYear, GeneratedAt: now.Format("2.1.2006"), Invoices: rows,
			Total: formatMoneyAmount(total),
		})
	}
	title := "Opomin"
	if len(documents) > 0 && documents[0].CustomerName != "" {
		title = documents[0].CustomerName + " Opomin"
	}

	var renderedHTML bytes.Buffer
	if err := generator.template.Execute(&renderedHTML, struct {
		Title     string
		CSS       template.CSS
		Documents []invoiceReminderDocument
		Signature template.URL
	}{
		Title: title, CSS: template.CSS(documentHeaderCSSTemplate + invoiceReminderCSSTemplate), Documents: documents,
		Signature: template.URL("data:image/webp;base64," + base64.StdEncoding.EncodeToString(invoiceReminderSignature)),
	}); err != nil {
		return nil, fmt.Errorf("render invoice reminder HTML: %w", err)
	}
	return generator.pdfRenderer.Render(ctx, renderedHTML.Bytes())
}

func invoiceReminderFilename(customerName string) string {
	filename := "opomini-" + time.Now().Format("2006-01-02")
	if customerName = strings.TrimSpace(customerName); customerName != "" {
		filename = safeFilenamePart(customerName, "customer") + "-" + filename
	}
	return filename + ".pdf"
}
