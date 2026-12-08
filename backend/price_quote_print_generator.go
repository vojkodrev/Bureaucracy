package main

import (
	"bytes"
	"context"
	_ "embed"
	"encoding/base64"
	"encoding/xml"
	"fmt"
	"html/template"
	"strings"

	"bureaucracy/backend/lib"
)

//go:embed print/price-quote/template.html
var priceQuoteHTMLTemplate string

//go:embed print/price-quote/template.css
var priceQuoteCSSTemplate string

type PriceQuotePrintGenerator struct {
	template    *template.Template
	pdfRenderer *HTMLPDFRenderer
}

func NewPriceQuotePrintGenerator(pdfRenderer *HTMLPDFRenderer) (*PriceQuotePrintGenerator, error) {
	tmpl, err := template.New("price-quote").Parse(documentHeaderHTMLTemplate + priceQuoteHTMLTemplate)
	if err != nil {
		return nil, fmt.Errorf("parse price quote print template: %w", err)
	}
	return &PriceQuotePrintGenerator{template: tmpl, pdfRenderer: pdfRenderer}, nil
}

func (generator *PriceQuotePrintGenerator) Generate(
	ctx context.Context,
	quote *PriceQuote,
	businessYear int,
) ([]byte, error) {
	if quote == nil {
		return nil, fmt.Errorf("price quote is required")
	}
	if err := validatePriceQuoteGrossTotal(quote); err != nil {
		return nil, err
	}
	displayNumber := fmt.Sprintf("%s-%d", quote.QuoteNumber, businessYear)
	items, taxes, calculatedTotals := buildPrintItems(quote.Items)
	netTotal := sumInvoiceNet(quote.Items)
	grossTotal := float64OrZero(quote.Amount)
	if quote.Amount == nil {
		grossTotal = sumInvoiceGross(quote.Items)
	}
	taxTotal := grossTotal - netTotal
	if err := validateCalculatedDocumentTotals("price quote", quote.QuoteNumber,
		lib.CurrencyCents(netTotal), lib.CurrencyCents(taxTotal), lib.CurrencyCents(grossTotal), calculatedTotals); err != nil {
		return nil, err
	}
	paymentQRCode, err := generatePriceQuoteUPNQRCode(quote, displayNumber, grossTotal)
	if err != nil {
		return nil, err
	}
	document := invoicePrintDocument{
		InvoiceNumber:       displayNumber,
		Title:               strings.TrimSpace(trimmedString(quote.CustomerName) + " " + displayNumber),
		PurchaseOrderNumber: trimmedString(quote.PurchaseOrderNumber),
		IssueDate:           formatDocumentDate(quote.IssueDate),
		DueDate:             formatDocumentDate(quote.DueDate),
		IssuePlace:          valueOrDefault(quote.IssuePlace, "1000 Ljubljana"),
		Customer: invoicePrintCustomer{
			Name: trimmedString(quote.CustomerName), Address: trimmedString(quote.CustomerAddress),
			Location: customerLocation(quote.CustomerPostalCode, quote.CustomerCity), TaxID: trimmedString(quote.CustomerTaxID),
		},
		IntroText: trimmedString(quote.IntroductoryText), Items: items,
		NetTotal: formatMoneyAmount(netTotal), TaxTotal: formatMoneyAmount(taxTotal),
		GrossTotal:    formatMoneyAmount(grossTotal),
		AmountInWords: lib.SlovenianAmountInWords(grossTotal),
		TaxSummaries:  taxes,
		ClosingText:   strings.ReplaceAll(trimmedString(quote.ClosingText), "#ŠTEVILKA#", displayNumber),
		PaymentQRCode: paymentQRCode,
	}
	setPrintDiscountTotals(&document, calculatedTotals)
	serialized, err := xml.Marshal(document)
	if err != nil {
		return nil, fmt.Errorf("create price quote XML: %w", err)
	}
	var printDocument invoicePrintDocument
	if err = xml.Unmarshal(serialized, &printDocument); err != nil {
		return nil, fmt.Errorf("read price quote XML: %w", err)
	}
	var rendered bytes.Buffer
	err = generator.template.Execute(&rendered, struct {
		CSS       template.CSS
		Document  invoicePrintDocument
		Header    documentPrintHeader
		Signature template.URL
		PaymentQR template.URL
	}{
		CSS: template.CSS(documentHeaderCSSTemplate + priceQuoteCSSTemplate), Document: printDocument,
		Header:    documentPrintHeader{Customer: printDocument.Customer, Logo: template.URL("data:image/webp;base64," + base64.StdEncoding.EncodeToString(logo))},
		Signature: template.URL("data:image/webp;base64," + base64.StdEncoding.EncodeToString(signature)),
		PaymentQR: template.URL(printDocument.PaymentQRCode),
	})
	if err != nil {
		return nil, fmt.Errorf("render price quote HTML: %w", err)
	}
	return generator.pdfRenderer.Render(ctx, rendered.Bytes())
}
