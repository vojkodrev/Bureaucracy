package main

import (
	"fmt"
	"strings"
)

func validateInvoiceCustomerBankDetails(invoice *Invoice) error {
	if invoice == nil {
		return fmt.Errorf("invoice is required")
	}
	if strings.TrimSpace(trimmedString(invoice.CustomerIBAN)) == "" {
		return fmt.Errorf("customer IBAN is required for invoice export")
	}
	if strings.TrimSpace(trimmedString(invoice.CustomerBIC)) == "" {
		return fmt.Errorf("customer BIC is required for invoice export")
	}
	return nil
}

func validateHalcomInvoiceCustomerDetails(invoice *Invoice) error {
	if err := validateInvoiceCustomerBankDetails(invoice); err != nil {
		return err
	}
	if err := validateInvoiceCustomerVATNumber(invoice); err != nil {
		return err
	}
	if trimmedString(invoice.CustomerRegistrationNumber) == "" {
		return fmt.Errorf("invoice %s: customer registration number is required for Halcom export", invoice.InvoiceNumber)
	}
	return nil
}
