package main

import (
	"context"
	"database/sql"
	"fmt"
	"regexp"
)

var customerVATNumberPattern = regexp.MustCompile(`^[A-Z0-9]{1,20}$`)

func validateCustomerVATNumber(value string) error {
	if value != "" && !customerVATNumberPattern.MatchString(value) {
		return fmt.Errorf("invalid customer VAT number. Use up to 20 uppercase letters and digits with no spaces")
	}
	return nil
}

func validateInvoiceCustomerVATNumber(invoice *Invoice) error {
	if invoice.CustomerTaxID == nil {
		return nil
	}
	if err := validateCustomerVATNumber(*invoice.CustomerTaxID); err != nil {
		return fmt.Errorf("invoice %s: %w", invoice.InvoiceNumber, err)
	}
	return nil
}

func validateDocumentCustomerVATNumber(ctx context.Context, tx *sql.Tx, databaseName string, customerCode *string) error {
	if customerCode == nil || *customerCode == "" {
		return nil
	}

	query := fmt.Sprintf(`SELECT IDStevilka FROM [%s].[dbo].[Partner] WITH (HOLDLOCK) WHERE Sifra = @customerCode`, databaseName)
	var vatNumber sql.NullString
	err := tx.QueryRowContext(ctx, query, sql.Named("customerCode", *customerCode)).Scan(&vatNumber)
	if err == sql.ErrNoRows {
		return nil
	}
	if err != nil {
		return fmt.Errorf("look up customer VAT number: %w", err)
	}
	return validateCustomerVATNumber(vatNumber.String)
}
