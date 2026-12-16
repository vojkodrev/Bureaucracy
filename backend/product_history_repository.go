package main

import (
	"context"
	"database/sql"
	"fmt"
	"strings"

	"bureaucracy/backend/graph/model"
)

func (repository *InvoiceRepository) CustomerProductHistory(
	ctx context.Context,
	businessYear string,
	customerID string,
	documentType model.DocumentType,
) ([]*InvoiceItem, error) {
	if !businessYearPattern.MatchString(businessYear) {
		return nil, fmt.Errorf("businessYear must contain only digits")
	}
	customerID = strings.TrimSpace(customerID)
	if customerID == "" {
		return nil, fmt.Errorf("customerId is required")
	}

	var documentTable, itemTable string
	itemUnit := "CAST(NULL AS nvarchar(255))"
	switch documentType {
	case model.DocumentTypeInvoice:
		documentTable, itemTable = "Racuni", "RacuniSpecifikacija"
	case model.DocumentTypeCreditNote:
		documentTable, itemTable = "Dobropis", "DobropisSpecifikacija"
		itemUnit = "rs.Enota"
	case model.DocumentTypeDeliveryNote:
		documentTable, itemTable = "DobavniceIzdaja", "DobavniceIzdajaSpecifikacija"
	case model.DocumentTypePriceQuote:
		documentTable, itemTable = "Predracuni", "PredracuniSpecifikacija"
	default:
		return nil, fmt.Errorf("invalid document type %q", documentType)
	}

	documentDatabaseName := fmt.Sprintf("BIRO%s5", businessYear)
	productDatabaseName := fmt.Sprintf("BIRO%s3", businessYear)
	query := fmt.Sprintf(`
		WITH RankedItems AS (
			SELECT rs.RecNo, rs.Zaporedje, LTRIM(RTRIM(rs.Artikel)) AS Artikel,
				rs.SifraDavka, rs.ZnesekBrezDavka, rs.Kolicina, rs.Rabat, rs.Znesek, %[5]s AS ItemUnit,
				ROW_NUMBER() OVER (
					PARTITION BY LTRIM(RTRIM(rs.Artikel))
					ORDER BY r.DatumIzstavitve DESC, r.Stevilka DESC, r.RecNo DESC, rs.Zaporedje, rs.RecNo
				) AS ProductRank
			FROM [%[1]s].[dbo].[%[3]s] r
			INNER JOIN [%[1]s].[dbo].[%[4]s] rs ON rs.Stevilka = r.Stevilka
			WHERE r.SifraPartnerja = @customerID
			  AND ISNULL(rs.Deleted, 0) = 0
			  AND NULLIF(LTRIM(RTRIM(rs.Artikel)), '') IS NOT NULL
		)
		SELECT `+fmt.Sprintf(invoiceItemColumns, "COALESCE(rs.ItemUnit, a.Enota)")+`
		FROM RankedItems rs
		LEFT JOIN [%[2]s].[dbo].[Artikel] a ON a.Artikel = rs.Artikel
		LEFT JOIN [%[2]s].[dbo].[PrometniDavek] pd ON pd.Sifra = rs.SifraDavka
		WHERE rs.ProductRank = 1
		ORDER BY rs.Artikel`, documentDatabaseName, productDatabaseName, documentTable, itemTable, itemUnit)
	return repository.queryItems(ctx, query, sql.Named("customerID", customerID))
}
