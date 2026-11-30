package main

import "encoding/xml"

type invoicePrintDocument struct {
	XMLName             xml.Name             `xml:"invoice"`
	InvoiceNumber       string               `xml:"number"`
	Title               string               `xml:"title"`
	IssueDate           string               `xml:"issueDate"`
	DueDate             string               `xml:"dueDate"`
	ServiceDate         string               `xml:"serviceDate"`
	IssuePlace          string               `xml:"issuePlace"`
	PurchaseOrderNumber string               `xml:"purchaseOrderNumber"`
	Customer            invoicePrintCustomer `xml:"customer"`
	IntroText           string               `xml:"introText"`
	Items               []invoicePrintItem   `xml:"items>item"`
	NetBeforeDiscount   string               `xml:"totals>netBeforeDiscount,omitempty"`
	DiscountTotal       string               `xml:"totals>discount,omitempty"`
	NetTotal            string               `xml:"totals>net"`
	TaxTotal            string               `xml:"totals>tax"`
	GrossTotal          string               `xml:"totals>gross"`
	AmountInWords       string               `xml:"amountInWords"`
	TaxSummaries        []invoicePrintTax    `xml:"taxes>tax"`
	ClosingText         string               `xml:"closingText"`
	PaymentQRCode       string               `xml:"paymentQRCode"`
	FiscalQRCode        string               `xml:"fiscalQRCode"`
	ZOI                 string               `xml:"zoi"`
	EOR                 string               `xml:"eor"`
	DocumentLabel       string               `xml:"documentLabel"`
	ShowDueDate         bool                 `xml:"showDueDate"`
	ShowOriginalInvoice bool                 `xml:"showOriginalInvoice"`
}

type invoicePrintCustomer struct {
	Name     string `xml:"name"`
	Address  string `xml:"address"`
	Location string `xml:"location"`
	Country  string `xml:"country"`
	TaxID    string `xml:"taxId"`
}

type invoicePrintItem struct {
	Sequence              string `xml:"sequence"`
	Description           string `xml:"description"`
	Quantity              string `xml:"quantity"`
	Unit                  string `xml:"unit"`
	UnitPrice             string `xml:"unitPrice"`
	Discount              string `xml:"discount"`
	DiscountAmount        string `xml:"discountAmount"`
	DiscountedPrice       string `xml:"discountedPrice"`
	TaxRate               string `xml:"taxRate"`
	UnitPriceWithTax      string `xml:"unitPriceWithTax"`
	NetAmount             string `xml:"netAmount"`
	OriginalInvoiceNumber string `xml:"originalInvoiceNumber"`
}

type invoicePrintTax struct {
	Description string `xml:"description"`
	Rate        string `xml:"rate"`
	NetAmount   string `xml:"netAmount"`
	TaxAmount   string `xml:"taxAmount"`
}

func setPrintDiscountTotals(document *invoicePrintDocument, totals calculatedInvoiceTotals) {
	if totals.hasDiscount {
		document.NetBeforeDiscount = formatMoneyAmount(float64(totals.netBeforeDiscount) / 100)
		document.DiscountTotal = formatMoneyAmount(float64(totals.discount) / 100)
	}
}
