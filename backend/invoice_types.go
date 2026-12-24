package main

import "time"

type Invoice struct {
	ID                         int            `json:"id"`
	InvoiceNumber              string         `json:"invoiceNumber"`
	IssueDate                  *time.Time     `json:"issueDate"`
	ServiceDate                *time.Time     `json:"serviceDate"`
	DueDate                    *time.Time     `json:"dueDate"`
	PaymentDate                *time.Time     `json:"paymentDate"`
	CustomerCode               *string        `json:"customerCode"`
	CustomerName               *string        `json:"customerName"`
	CustomerAddress            *string        `json:"customerAddress"`
	CustomerPostalCode         *string        `json:"customerPostalCode"`
	CustomerCity               *string        `json:"customerCity"`
	CustomerCountry            *string        `json:"customerCountry"`
	CustomerCountryName        *string        `json:"-"`
	CustomerTaxID              *string        `json:"customerTaxId"`
	CustomerRegistrationNumber *string        `json:"customerRegistrationNumber"`
	CustomerIBAN               *string        `json:"customerIban"`
	CustomerBIC                *string        `json:"customerBic"`
	IssuePlace                 *string        `json:"issuePlace"`
	CustomerContact            *string        `json:"customerContact"`
	Currency                   *string        `json:"currency"`
	Amount                     *float64       `json:"amount"`
	CreditedAmount             float64        `json:"creditedAmount"`
	CreditNoteCount            int            `json:"creditNoteCount"`
	NetTotal                   *float64       `json:"netTotal"`
	PaidAmount                 *float64       `json:"paidAmount"`
	PurchaseOrderNumber        *string        `json:"purchaseOrderNumber"`
	DeliveryNoteNumber         *string        `json:"deliveryNoteNumber"`
	PaymentReference           *string        `json:"paymentReference"`
	IntroductoryText           *string        `json:"introductoryText"`
	ClosingText                *string        `json:"closingText"`
	Cancelled                  *bool          `json:"cancelled"`
	ZOI                        *string        `json:"zoi"`
	EOR                        *string        `json:"eor"`
	FURSIssueDateTime          *time.Time     `json:"-"`
	Items                      []*InvoiceItem `json:"items"`

	defaultIntroductoryText *string
}

type InvoiceItem struct {
	ID                    int      `json:"id"`
	Sequence              *int     `json:"sequence"`
	ProductCode           *string  `json:"productCode"`
	ProductName           *string  `json:"productName"`
	Unit                  *string  `json:"unit"`
	TaxCode               *string  `json:"taxCode"`
	TaxRate               *float64 `json:"taxRate"`
	UnitPrice             *float64 `json:"unitPrice"`
	UnitTaxAmount         *float64 `json:"unitTaxAmount"`
	Quantity              *float64 `json:"quantity"`
	Discount              *float64 `json:"discount"`
	NetAmount             *float64 `json:"netAmount"`
	GrossAmount           *float64 `json:"grossAmount"`
	OriginalInvoiceNumber *string  `json:"originalInvoiceNumber"`
}

type CreditNote struct {
	ID                  int            `json:"id"`
	CreditNoteNumber    string         `json:"creditNoteNumber"`
	IssueDate           *time.Time     `json:"issueDate"`
	ServiceDate         *time.Time     `json:"serviceDate"`
	DueDate             *time.Time     `json:"dueDate"`
	CustomerCode        *string        `json:"customerCode"`
	CustomerName        *string        `json:"customerName"`
	CustomerAddress     *string        `json:"customerAddress"`
	CustomerPostalCode  *string        `json:"customerPostalCode"`
	CustomerCity        *string        `json:"customerCity"`
	CustomerCountry     *string        `json:"customerCountry"`
	CustomerCountryName *string        `json:"-"`
	CustomerTaxID       *string        `json:"customerTaxId"`
	IssuePlace          *string        `json:"issuePlace"`
	Currency            *string        `json:"currency"`
	Amount              *float64       `json:"amount"`
	NetTotal            *float64       `json:"netTotal"`
	IntroductoryText    *string        `json:"introductoryText"`
	ClosingText         *string        `json:"closingText"`
	PurchaseOrderNumber *string        `json:"purchaseOrderNumber"`
	Cancelled           *bool          `json:"cancelled"`
	Items               []*InvoiceItem `json:"items"`
}

type CreditNotePage struct {
	CreditNotes []*CreditNote `json:"creditNotes"`
	TotalCount  int           `json:"totalCount"`
	Page        int           `json:"page"`
	PageSize    int           `json:"pageSize"`
	TotalPages  int           `json:"totalPages"`
}

type InvoicePage struct {
	Invoices   []*Invoice `json:"invoices"`
	TotalCount int        `json:"totalCount"`
	Page       int        `json:"page"`
	PageSize   int        `json:"pageSize"`
	TotalPages int        `json:"totalPages"`
}

type InvoiceCustomerSummary struct {
	CustomerCode     *string    `json:"customerCode"`
	CustomerName     *string    `json:"customerName"`
	Invoices         []*Invoice `json:"invoices"`
	TotalPaid        float64    `json:"totalPaid"`
	TotalOutstanding float64    `json:"totalOutstanding"`
	TotalOverdue     float64    `json:"totalOverdue"`
	TotalInvoiced    float64    `json:"totalInvoiced"`
}

type InvoiceCustomerSummaryPage struct {
	CustomerSummaries []*InvoiceCustomerSummary `json:"customerSummaries"`
	TotalCount        int                       `json:"totalCount"`
	Page              int                       `json:"page"`
	PageSize          int                       `json:"pageSize"`
	TotalPages        int                       `json:"totalPages"`
}

type BankStatementInvoicePayment struct {
	InvoiceNumber  string     `json:"invoiceNumber"`
	PaymentDate    *time.Time `json:"paymentDate"`
	Amount         *float64   `json:"amount"`
	CreditedAmount float64    `json:"creditedAmount"`
	PaidAmount     *float64   `json:"paidAmount"`
}
