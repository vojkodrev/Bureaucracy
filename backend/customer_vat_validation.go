package main

import (
	"context"
	"database/sql"
	"fmt"
	"regexp"
	"strings"
)

var customerVATNumberPattern = regexp.MustCompile(`^[A-Z0-9]{1,20}$`)

func validateCustomerVATNumber(value string) error {
	if strings.TrimSpace(value) == "" {
		return fmt.Errorf("customer VAT number is required")
	}
	if !customerVATNumberPattern.MatchString(value) {
		return fmt.Errorf("invalid customer VAT number. Use up to 20 uppercase letters and digits with no spaces")
	}
	return nil
}

func validateInvoiceCustomerVATNumber(invoice *Invoice) error {
	var vatNumber string
	if invoice.CustomerTaxID != nil {
		vatNumber = *invoice.CustomerTaxID
	}
	if err := validateCustomerVATNumber(vatNumber); err != nil {
		return fmt.Errorf("invoice %s: %w", invoice.InvoiceNumber, err)
	}
	return nil
}

func validateDocumentCustomerVATNumber(ctx context.Context, tx *sql.Tx, databaseName string, customerCode *string) error {
	if trimmedString(customerCode) == "" {
		return fmt.Errorf("select a customer with a VAT number")
	}

	query := fmt.Sprintf(`SELECT IDStevilka FROM [%s].[dbo].[Partner] WITH (HOLDLOCK) WHERE Sifra = @customerCode`, databaseName)
	var vatNumber sql.NullString
	err := tx.QueryRowContext(ctx, query, sql.Named("customerCode", *customerCode)).Scan(&vatNumber)
	if err == sql.ErrNoRows {
		return fmt.Errorf("customer %q was not found", *customerCode)
	}
	if err != nil {
		return fmt.Errorf("look up customer VAT number: %w", err)
	}
	return validateCustomerVATNumber(vatNumber.String)
}
