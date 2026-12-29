package main

import (
	"context"
	"database/sql"
	"fmt"
	"math"
	"strings"

	"bureaucracy/backend/graph/model"
	"bureaucracy/backend/lib"
)

type ProductRepository struct {
	database *sql.DB
}

func (repository *ProductRepository) GetByCode(ctx context.Context, businessYear string, productCode string) (*Product, error) {
	if !businessYearPattern.MatchString(businessYear) {
		return nil, fmt.Errorf("businessYear must contain only digits")
	}
	productCode = strings.TrimSpace(productCode)
	if productCode == "" {
		return nil, fmt.Errorf("productCode is required")
	}

	databaseName := fmt.Sprintf("BIRO%s3", businessYear)
	product := &Product{}
	err := repository.database.QueryRowContext(ctx, fmt.Sprintf(`
		SELECT RecNo, Artikel, Opis, BarKoda, Enota, CenaBrezDavka,
			CenaZDavkom, CAST(Davek AS float), SifraDavka
		FROM [%s].[dbo].[Artikel]
		WHERE Artikel = @productCode`, databaseName),
		sql.Named("productCode", productCode),
	).Scan(
		&product.ID,
		&product.ProductCode,
		&product.Name,
		&product.Barcode,
		&product.Unit,
		&product.NetPrice,
		&product.GrossPrice,
		&product.TaxRate,
		&product.TaxCode,
	)
	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("get product: %w", err)
	}
	return product, nil
}

func (repository *ProductRepository) Save(ctx context.Context, businessYear string, input model.ProductInput) (*Product, error) {
	if !businessYearPattern.MatchString(businessYear) {
		return nil, fmt.Errorf("businessYear must contain only digits")
	}
	input.ProductCode = strings.TrimSpace(input.ProductCode)
	if input.ProductCode == "" {
		return nil, fmt.Errorf("productCode is required")
	}
	if len([]rune(input.ProductCode)) > 25 {
		return nil, fmt.Errorf("productCode must be at most 25 characters")
	}
	input.Name = trimmedProductString(input.Name)
	input.Unit = trimmedProductString(input.Unit)
	input.TaxCode = trimmedProductString(input.TaxCode)
	if input.Name == nil {
		return nil, fmt.Errorf("name is required")
	}
	if len([]rune(*input.Name)) > 100 {
		return nil, fmt.Errorf("name must be at most 100 characters")
	}
	if input.Unit != nil && len([]rune(*input.Unit)) > 10 {
		return nil, fmt.Errorf("unit must be at most 10 characters")
	}
	if input.TaxCode != nil && len([]rune(*input.TaxCode)) > 2 {
		return nil, fmt.Errorf("taxCode must be at most 2 characters")
	}
	for name, value := range map[string]*float64{
		"netPrice": input.NetPrice, "grossPrice": input.GrossPrice, "taxRate": input.TaxRate,
	} {
		if value != nil && (*value < 0 || math.IsNaN(*value) || math.IsInf(*value, 0)) {
			return nil, fmt.Errorf("%s must be a non-negative number", name)
		}
	}

	databaseName := fmt.Sprintf("BIRO%s3", businessYear)
	arguments := []any{
		sql.Named("productCode", input.ProductCode),
		sql.Named("name", input.Name),
		sql.Named("unit", input.Unit),
		sql.Named("netPrice", input.NetPrice),
		sql.Named("grossPrice", input.GrossPrice),
		sql.Named("taxRate", input.TaxRate),
		sql.Named("taxCode", input.TaxCode),
	}

	if input.ID != nil && *input.ID > 0 {
		tx, err := repository.database.BeginTx(ctx, nil)
		if err != nil {
			return nil, fmt.Errorf("begin updating product: %w", err)
		}
		defer func() { _ = tx.Rollback() }()

		oldCode, err := lockMasterRecordCode(ctx, tx, databaseName, "Artikel", "Artikel", *input.ID)
		if err == sql.ErrNoRows {
			return nil, fmt.Errorf("product RecNo %d was not found", *input.ID)
		}
		if err != nil {
			return nil, fmt.Errorf("lock product for update: %w", err)
		}
		if input.ProductCode != strings.TrimRight(oldCode.String, " ") {
			blocker, err := productReferenceBlocker(ctx, tx, businessYear, oldCode)
			if err != nil {
				return nil, err
			}
			if blocker != "" {
				return nil, fmt.Errorf("product %s code cannot be changed because %s", oldCode.String, blocker)
			}
		}

		arguments = append(arguments, sql.Named("id", *input.ID))
		result, err := tx.ExecContext(ctx, fmt.Sprintf(`
			UPDATE [%s].[dbo].[Artikel]
			SET Artikel=@productCode, Opis=@name, Enota=@unit,
				CenaBrezDavka=@netPrice, CenaZDavkom=@grossPrice,
				Davek=@taxRate, SifraDavka=@taxCode
			WHERE RecNo=@id`, databaseName), arguments...)
		if err != nil {
			return nil, fmt.Errorf("update product: %w", err)
		}
		affected, err := result.RowsAffected()
		if err != nil || affected != 1 {
			return nil, fmt.Errorf("product RecNo %d was not found", *input.ID)
		}
		if err := tx.Commit(); err != nil {
			return nil, fmt.Errorf("commit product update: %w", err)
		}
	} else {
		_, err := repository.database.ExecContext(ctx, fmt.Sprintf(`
			INSERT INTO [%s].[dbo].[Artikel] (
				Artikel, Opis, Enota, CenaBrezDavka,
				CenaZDavkom, Davek, SifraDavka
			) VALUES (
				@productCode, @name, @unit, @netPrice,
				@grossPrice, @taxRate, @taxCode
			)`, databaseName), arguments...)
		if err != nil {
			return nil, fmt.Errorf("insert product: %w", err)
		}
	}

	return repository.GetByCode(ctx, businessYear, input.ProductCode)
}

func (repository *ProductRepository) Delete(ctx context.Context, businessYear string, productID int) error {
	if !businessYearPattern.MatchString(businessYear) {
		return fmt.Errorf("businessYear must contain only digits")
	}
	if productID <= 0 {
		return fmt.Errorf("productId must be positive")
	}

	databaseName := fmt.Sprintf("BIRO%s3", businessYear)
	tx, err := repository.database.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("begin deleting product: %w", err)
	}
	defer func() { _ = tx.Rollback() }()

	code, err := lockMasterRecordCode(ctx, tx, databaseName, "Artikel", "Artikel", productID)
	if err == sql.ErrNoRows {
		return fmt.Errorf("product RecNo %d was not found", productID)
	}
	if err != nil {
		return fmt.Errorf("lock product for deletion: %w", err)
	}
	blocker, err := productReferenceBlocker(ctx, tx, businessYear, code)
	if err != nil {
		return err
	}
	if blocker != "" {
		return fmt.Errorf("product %s cannot be deleted because %s", code.String, blocker)
	}

	result, err := tx.ExecContext(ctx, fmt.Sprintf(`DELETE FROM [%s].[dbo].[Artikel] WHERE RecNo=@id`, databaseName),
		sql.Named("id", productID))
	if err != nil {
		return fmt.Errorf("delete product: %w", err)
	}
	affected, err := result.RowsAffected()
	if err != nil {
		return fmt.Errorf("check deleted product: %w", err)
	}
	if affected != 1 {
		return fmt.Errorf("product RecNo %d was not found", productID)
	}
	if err := tx.Commit(); err != nil {
		return fmt.Errorf("commit product deletion: %w", err)
	}
	return nil
}

func productReferenceBlocker(ctx context.Context, tx *sql.Tx, businessYear string, code sql.NullString) (string, error) {
	documentDatabase := fmt.Sprintf("BIRO%s5", businessYear)
	query := fmt.Sprintf(`
		SELECT CASE
			WHEN EXISTS (
				SELECT 1 FROM [%[1]s].[dbo].[RacuniSpecifikacija] WITH (HOLDLOCK)
				WHERE Artikel=@code AND ISNULL(Deleted, 0)=0
			) THEN 'it is used on an invoice'
			WHEN EXISTS (
				SELECT 1 FROM [%[1]s].[dbo].[DobropisSpecifikacija] WITH (HOLDLOCK)
				WHERE Artikel=@code AND ISNULL(Deleted, 0)=0
			) THEN 'it is used on a credit note'
			WHEN EXISTS (
				SELECT 1 FROM [%[1]s].[dbo].[DobavniceIzdajaSpecifikacija] WITH (HOLDLOCK)
				WHERE Artikel=@code AND ISNULL(Deleted, 0)=0
			) THEN 'it is used on a delivery note'
			WHEN EXISTS (
				SELECT 1 FROM [%[1]s].[dbo].[PredracuniSpecifikacija] WITH (HOLDLOCK)
				WHERE Artikel=@code AND ISNULL(Deleted, 0)=0
			) THEN 'it is used on a price quote'
			ELSE '' END`, documentDatabase)
	var blocker string
	if err := tx.QueryRowContext(ctx, query, sql.Named("code", code)).Scan(&blocker); err != nil {
		return "", fmt.Errorf("check product references: %w", err)
	}
	return blocker, nil
}

func trimmedProductString(value *string) *string {
	if value == nil {
		return nil
	}
	trimmed := strings.TrimSpace(*value)
	if trimmed == "" {
		return nil
	}
	return &trimmed
}

func NewProductRepository(database *sql.DB) *ProductRepository {
	return &ProductRepository{database: database}
}

func (repository *ProductRepository) Search(
	ctx context.Context,
	businessYear string,
	productCode *string,
	productName *string,
	similarName *string,
	sortBy *string,
	sortDirection *string,
	page int,
	pageSize int,
) (*ProductPage, error) {
	if !businessYearPattern.MatchString(businessYear) {
		return nil, fmt.Errorf("businessYear must contain only digits")
	}
	if page < 1 {
		return nil, fmt.Errorf("page must be at least 1")
	}
	if pageSize < 1 || pageSize > 10000 {
		return nil, fmt.Errorf("pageSize must be between 1 and 10000")
	}
	similaritySearch := normalizedProductName(similarName)
	if similarName != nil && similaritySearch == "" {
		return nil, fmt.Errorf("similarName must contain letters or numbers")
	}
	orderBy, err := productOrderBy(sortBy, sortDirection)
	if err != nil {
		return nil, err
	}

	databaseName := fmt.Sprintf("BIRO%s3", businessYear)
	invoiceJoin := fmt.Sprintf(`LEFT JOIN (
			SELECT Artikel AS ProductCode, COUNT(DISTINCT Stevilka) AS InvoiceCount
			FROM [BIRO%s5].[dbo].[RacuniSpecifikacija]
			WHERE ISNULL(Deleted, 0) = 0
			GROUP BY Artikel
		) invoices ON invoices.ProductCode = product.Artikel`, businessYear)
	queryArguments := []any{
		sql.Named("productCode", lib.OptionalLikePattern(productCode)),
		sql.Named("productName", lib.WordsLikePattern(productName)),
	}

	if similaritySearch == "" {
		return repository.searchProducts(ctx, databaseName, invoiceJoin, queryArguments, orderBy, page, pageSize)
	}

	return repository.searchProductsBySimilarity(ctx, databaseName, invoiceJoin, queryArguments, orderBy,
		*similarName, similarityDistanceLimit(similaritySearch), sortBy != nil, page, pageSize)
}

func (repository *ProductRepository) searchProducts(
	ctx context.Context,
	databaseName string,
	invoiceJoin string,
	queryArguments []any,
	orderBy string,
	page int,
	pageSize int,
) (*ProductPage, error) {
	var totalCount int
	err := repository.database.QueryRowContext(ctx, fmt.Sprintf(`
		SELECT COUNT(*)
		FROM [%s].[dbo].[Artikel]
		WHERE (@productCode = '' OR Artikel LIKE @productCode ESCAPE '\')
		  AND (@productName = '' OR Opis LIKE @productName ESCAPE '\')`, databaseName),
		queryArguments...,
	).Scan(&totalCount)
	if err != nil {
		return nil, fmt.Errorf("count products: %w", err)
	}

	queryArguments = append(queryArguments,
		sql.Named("offset", (page-1)*pageSize),
		sql.Named("pageSize", pageSize),
	)
	rows, err := repository.database.QueryContext(ctx, fmt.Sprintf(`
		SELECT
			RecNo,
			Artikel,
			Opis,
			BarKoda,
			Enota,
			CenaBrezDavka,
			CenaZDavkom,
			CAST(Davek AS float),
			SifraDavka,
			COALESCE(invoices.InvoiceCount, 0) AS InvoiceCount
		FROM [%s].[dbo].[Artikel] product
		%s
		WHERE (@productCode = '' OR Artikel LIKE @productCode ESCAPE '\')
		  AND (@productName = '' OR Opis LIKE @productName ESCAPE '\')
		ORDER BY %s
		OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY`, databaseName, invoiceJoin, orderBy),
		queryArguments...,
	)
	if err != nil {
		return nil, fmt.Errorf("search products: %w", err)
	}
	defer rows.Close()

	products := make([]*Product, 0)
	for rows.Next() {
		product := &Product{}
		if err := rows.Scan(
			&product.ID,
			&product.ProductCode,
			&product.Name,
			&product.Barcode,
			&product.Unit,
			&product.NetPrice,
			&product.GrossPrice,
			&product.TaxRate,
			&product.TaxCode, &product.InvoiceCount,
		); err != nil {
			return nil, fmt.Errorf("scan product: %w", err)
		}
		products = append(products, product)
	}

	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("read products: %w", err)
	}

	totalPages := 0
	if totalCount > 0 {
		totalPages = (totalCount + pageSize - 1) / pageSize
	}
	return &ProductPage{
		Products:   products,
		TotalCount: totalCount,
		Page:       page,
		PageSize:   pageSize,
		TotalPages: totalPages,
	}, nil
}

func (repository *ProductRepository) searchProductsBySimilarity(
	ctx context.Context,
	databaseName string,
	invoiceJoin string,
	queryArguments []any,
	orderBy string,
	similarName string,
	maximumDistance int,
	hasExplicitSort bool,
	page int,
	pageSize int,
) (*ProductPage, error) {
	queryArguments = append(queryArguments,
		sql.Named("similarName", similarName),
		sql.Named("maximumDistance", maximumDistance),
	)

	var totalCount int
	err := repository.database.QueryRowContext(ctx, fmt.Sprintf(`
		USE [%s];
		SELECT COUNT(*)
		FROM [dbo].[Artikel]
		CROSS APPLY (VALUES (
			LOWER(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
				LTRIM(RTRIM(@similarName)), ' ', ''), '-', ''), '_', ''), '.', ''), '/', ''), '\', '')),
			LOWER(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
				LTRIM(RTRIM(Opis)), ' ', ''), '-', ''), '_', ''), '.', ''), '/', ''), '\', ''))
		)) AS Normalized(SearchName, ProductName)
		CROSS APPLY (VALUES (EDIT_DISTANCE(
			Normalized.SearchName, Normalized.ProductName, @maximumDistance + 1
		)))
			AS Similarity(Distance)
		WHERE (@productCode = '' OR Artikel LIKE @productCode ESCAPE '\')
		  AND (@productName = '' OR Opis LIKE @productName ESCAPE '\')
		  AND Opis IS NOT NULL
		  AND Similarity.Distance <= @maximumDistance`, databaseName),
		queryArguments...,
	).Scan(&totalCount)
	if err != nil {
		return nil, fmt.Errorf("count similar products: %w", err)
	}

	resultOrderBy := "Similarity.Distance, Artikel, RecNo"
	if hasExplicitSort {
		resultOrderBy = orderBy
	}
	queryArguments = append(queryArguments,
		sql.Named("offset", (page-1)*pageSize),
		sql.Named("pageSize", pageSize),
	)
	rows, err := repository.database.QueryContext(ctx, fmt.Sprintf(`
		USE [%s];
		SELECT RecNo, Artikel, Opis, BarKoda, Enota, CenaBrezDavka,
			CenaZDavkom, CAST(Davek AS float), SifraDavka,
			COALESCE(invoices.InvoiceCount, 0) AS InvoiceCount
		FROM [dbo].[Artikel] product
		%s
		CROSS APPLY (VALUES (
			LOWER(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
				LTRIM(RTRIM(@similarName)), ' ', ''), '-', ''), '_', ''), '.', ''), '/', ''), '\', '')),
			LOWER(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
				LTRIM(RTRIM(Opis)), ' ', ''), '-', ''), '_', ''), '.', ''), '/', ''), '\', ''))
		)) AS Normalized(SearchName, ProductName)
		CROSS APPLY (VALUES (EDIT_DISTANCE(
			Normalized.SearchName, Normalized.ProductName, @maximumDistance + 1
		)))
			AS Similarity(Distance)
		WHERE (@productCode = '' OR Artikel LIKE @productCode ESCAPE '\')
		  AND (@productName = '' OR Opis LIKE @productName ESCAPE '\')
		  AND Opis IS NOT NULL
		  AND Similarity.Distance <= @maximumDistance
		ORDER BY %s
		OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY`,
		databaseName, invoiceJoin, resultOrderBy), queryArguments...)
	if err != nil {
		return nil, fmt.Errorf("search similar products: %w", err)
	}
	defer rows.Close()

	products := make([]*Product, 0)
	for rows.Next() {
		product := &Product{}
		if err := rows.Scan(
			&product.ID, &product.ProductCode, &product.Name, &product.Barcode,
			&product.Unit, &product.NetPrice, &product.GrossPrice, &product.TaxRate,
			&product.TaxCode, &product.InvoiceCount,
		); err != nil {
			return nil, fmt.Errorf("scan similar product: %w", err)
		}
		products = append(products, product)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("read similar products: %w", err)
	}

	totalPages := 0
	if totalCount > 0 {
		totalPages = (totalCount + pageSize - 1) / pageSize
	}
	return &ProductPage{Products: products, TotalCount: totalCount, Page: page,
		PageSize: pageSize, TotalPages: totalPages}, nil
}

func (repository *ProductRepository) InvoiceCount(ctx context.Context, businessYear string, productCode string) (int, error) {
	if !businessYearPattern.MatchString(businessYear) {
		return 0, fmt.Errorf("businessYear must contain only digits")
	}
	var count int
	err := repository.database.QueryRowContext(ctx, fmt.Sprintf(`
		SELECT COUNT(DISTINCT Stevilka)
		FROM [BIRO%s5].[dbo].[RacuniSpecifikacija]
		WHERE Artikel = @productCode AND ISNULL(Deleted, 0) = 0`, businessYear),
		sql.Named("productCode", strings.TrimSpace(productCode)),
	).Scan(&count)
	if err != nil {
		return 0, fmt.Errorf("count product invoices: %w", err)
	}
	return count, nil
}

func normalizedProductName(value *string) string {
	if value == nil {
		return ""
	}
	return strings.NewReplacer(
		" ", "", "-", "", "_", "", ".", "", "/", "", "\\", "",
	).Replace(strings.ToLower(strings.TrimSpace(*value)))
}

func similarityDistanceLimit(name string) int {
	// Allow small suffixes such as "40x40" or "cm", while keeping short names strict.
	return min(10, max(2, (len([]rune(name))+2)/3))
}

func productOrderBy(sortBy *string, sortDirection *string) (string, error) {
	if sortBy == nil && sortDirection == nil {
		return "Artikel, RecNo", nil
	}
	if sortBy == nil || sortDirection == nil {
		return "", fmt.Errorf("sortBy and sortDirection must be provided together")
	}

	columns := map[string]string{
		"productCode":  "Artikel",
		"name":         "Opis",
		"barcode":      "BarKoda",
		"unit":         "Enota",
		"netPrice":     "CenaBrezDavka",
		"grossPrice":   "CenaZDavkom",
		"taxRate":      "Davek",
		"taxCode":      "SifraDavka",
		"invoiceCount": "InvoiceCount",
	}
	column, ok := columns[*sortBy]
	if !ok {
		return "", fmt.Errorf("invalid product sort column %q", *sortBy)
	}
	direction := strings.ToUpper(*sortDirection)
	if direction != "ASC" && direction != "DESC" {
		return "", fmt.Errorf("sortDirection must be asc or desc")
	}
	return column + " " + direction + ", RecNo " + direction, nil
}
