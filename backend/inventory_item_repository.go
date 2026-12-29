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

type InventoryItemRepository struct {
	database *sql.DB
}

func NewInventoryItemRepository(database *sql.DB) *InventoryItemRepository {
	return &InventoryItemRepository{database: database}
}

func (repository *InventoryItemRepository) GetByCode(ctx context.Context, businessYear string, inventoryItemCode string) (*InventoryItem, error) {
	if !businessYearPattern.MatchString(businessYear) {
		return nil, fmt.Errorf("businessYear must contain only digits")
	}
	inventoryItemCode = strings.TrimSpace(inventoryItemCode)
	if inventoryItemCode == "" {
		return nil, fmt.Errorf("inventoryItemCode is required")
	}
	item := &InventoryItem{}
	err := repository.database.QueryRowContext(ctx, fmt.Sprintf(`
		SELECT RecNo, Artikel, Opis, Enota, MinimalnaZaloga
		FROM [%s].[dbo].[ArtikelNabava]
		WHERE Artikel = @inventoryItemCode`, fmt.Sprintf("BIRO%s3", businessYear)),
		sql.Named("inventoryItemCode", inventoryItemCode),
	).Scan(&item.ID, &item.ProductCode, &item.Name, &item.Unit, &item.MinimumStockLevel)
	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("get inventory item: %w", err)
	}
	return item, nil
}

func (repository *InventoryItemRepository) Save(ctx context.Context, businessYear string, input model.InventoryItemInput) (*InventoryItem, error) {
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
	if input.Name == nil {
		return nil, fmt.Errorf("name is required")
	}
	if len([]rune(*input.Name)) > 100 {
		return nil, fmt.Errorf("name must be at most 100 characters")
	}
	if input.Unit != nil && len([]rune(*input.Unit)) > 10 {
		return nil, fmt.Errorf("unit must be at most 10 characters")
	}
	if input.MinimumStockLevel != nil && (*input.MinimumStockLevel < 0 || math.IsNaN(*input.MinimumStockLevel) || math.IsInf(*input.MinimumStockLevel, 0)) {
		return nil, fmt.Errorf("minimumStockLevel must be a non-negative number")
	}
	databaseName := fmt.Sprintf("BIRO%s3", businessYear)
	arguments := []any{sql.Named("productCode", input.ProductCode), sql.Named("name", input.Name), sql.Named("unit", input.Unit), sql.Named("minimumStockLevel", input.MinimumStockLevel)}
	if input.ID != nil && *input.ID > 0 {
		tx, err := repository.database.BeginTx(ctx, nil)
		if err != nil {
			return nil, fmt.Errorf("begin updating inventory item: %w", err)
		}
		defer func() { _ = tx.Rollback() }()

		oldCode, err := lockMasterRecordCode(ctx, tx, databaseName, "ArtikelNabava", "Artikel", *input.ID)
		if err == sql.ErrNoRows {
			return nil, fmt.Errorf("inventory item RecNo %d was not found", *input.ID)
		}
		if err != nil {
			return nil, fmt.Errorf("lock inventory item for update: %w", err)
		}
		if input.ProductCode != strings.TrimRight(oldCode.String, " ") {
			usedOnReceipt, err := inventoryItemUsedOnReceipt(ctx, tx, businessYear, oldCode)
			if err != nil {
				return nil, err
			}
			if usedOnReceipt {
				return nil, fmt.Errorf("inventory item %s code cannot be changed because it is used on a goods receipt", oldCode.String)
			}
		}

		arguments = append(arguments, sql.Named("id", *input.ID))
		result, err := tx.ExecContext(ctx, fmt.Sprintf(`
			UPDATE [%s].[dbo].[ArtikelNabava]
			SET Artikel=@productCode, Opis=@name, Enota=@unit, MinimalnaZaloga=@minimumStockLevel
			WHERE RecNo=@id`, databaseName), arguments...)
		if err != nil {
			return nil, fmt.Errorf("update inventory item: %w", err)
		}
		affected, err := result.RowsAffected()
		if err != nil || affected != 1 {
			return nil, fmt.Errorf("inventory item RecNo %d was not found", *input.ID)
		}
		if err := tx.Commit(); err != nil {
			return nil, fmt.Errorf("commit inventory item update: %w", err)
		}
	} else {
		_, err := repository.database.ExecContext(ctx, fmt.Sprintf(`INSERT INTO [%s].[dbo].[ArtikelNabava] (Artikel, Opis, Enota, MinimalnaZaloga) VALUES (@productCode, @name, @unit, @minimumStockLevel)`, databaseName), arguments...)
		if err != nil {
			return nil, fmt.Errorf("insert inventory item: %w", err)
		}
	}
	return repository.GetByCode(ctx, businessYear, input.ProductCode)
}

func (repository *InventoryItemRepository) Delete(ctx context.Context, businessYear string, inventoryItemID int) error {
	if !businessYearPattern.MatchString(businessYear) {
		return fmt.Errorf("businessYear must contain only digits")
	}
	if inventoryItemID <= 0 {
		return fmt.Errorf("inventoryItemId must be positive")
	}

	databaseName := fmt.Sprintf("BIRO%s3", businessYear)
	tx, err := repository.database.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("begin deleting inventory item: %w", err)
	}
	defer func() { _ = tx.Rollback() }()

	code, err := lockMasterRecordCode(ctx, tx, databaseName, "ArtikelNabava", "Artikel", inventoryItemID)
	if err == sql.ErrNoRows {
		return fmt.Errorf("inventory item RecNo %d was not found", inventoryItemID)
	}
	if err != nil {
		return fmt.Errorf("lock inventory item for deletion: %w", err)
	}
	usedOnReceipt, err := inventoryItemUsedOnReceipt(ctx, tx, businessYear, code)
	if err != nil {
		return err
	}
	if usedOnReceipt {
		return fmt.Errorf("inventory item %s cannot be deleted because it is used on a goods receipt", code.String)
	}

	result, err := tx.ExecContext(ctx, fmt.Sprintf(`DELETE FROM [%s].[dbo].[ArtikelNabava] WHERE RecNo=@id`, databaseName),
		sql.Named("id", inventoryItemID))
	if err != nil {
		return fmt.Errorf("delete inventory item: %w", err)
	}
	affected, err := result.RowsAffected()
	if err != nil {
		return fmt.Errorf("check deleted inventory item: %w", err)
	}
	if affected != 1 {
		return fmt.Errorf("inventory item RecNo %d was not found", inventoryItemID)
	}
	if err := tx.Commit(); err != nil {
		return fmt.Errorf("commit inventory item deletion: %w", err)
	}
	return nil
}

func inventoryItemUsedOnReceipt(ctx context.Context, tx *sql.Tx, businessYear string, code sql.NullString) (bool, error) {
	receiptDatabase := fmt.Sprintf("BIRO%s5", businessYear)
	query := fmt.Sprintf(`
		SELECT CASE WHEN EXISTS (
			SELECT 1 FROM [%s].[dbo].[DobavaSpecifikacija] WITH (HOLDLOCK)
			WHERE Artikel=@code AND ISNULL(Deleted, 0)=0
		) THEN 1 ELSE 0 END`, receiptDatabase)
	var usedOnReceipt bool
	if err := tx.QueryRowContext(ctx, query, sql.Named("code", code)).Scan(&usedOnReceipt); err != nil {
		return false, fmt.Errorf("check inventory item references: %w", err)
	}
	return usedOnReceipt, nil
}

func (repository *InventoryItemRepository) Search(
	ctx context.Context,
	businessYear string,
	inventoryItemCode *string,
	inventoryItemName *string,
	similarName *string,
	sortBy *string,
	sortDirection *string,
	page int,
	pageSize int,
) (*InventoryItemPage, error) {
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
	orderBy, err := inventoryItemOrderBy(sortBy, sortDirection)
	if err != nil {
		return nil, err
	}

	databaseName := fmt.Sprintf("BIRO%s3", businessYear)
	arguments := []any{
		sql.Named("inventoryItemCode", lib.OptionalLikePattern(inventoryItemCode)),
		sql.Named("inventoryItemName", lib.WordsLikePattern(inventoryItemName)),
	}
	if similaritySearch == "" {
		return repository.searchInventoryItems(
			ctx, databaseName, fmt.Sprintf("BIRO%s5", businessYear), arguments, orderBy, page, pageSize,
		)
	}
	return repository.searchInventoryItemsBySimilarity(
		ctx, databaseName, fmt.Sprintf("BIRO%s5", businessYear), arguments, orderBy, *similarName,
		similarityDistanceLimit(similaritySearch), sortBy != nil, page, pageSize,
	)
}

// SearchLowStock returns items whose stock is below the configured
// minimum or no more than 20 percent above it. Items without a positive minimum are omitted.
func (repository *InventoryItemRepository) SearchLowStock(
	ctx context.Context,
	businessYear string,
	inventoryItemCode *string,
	inventoryItemName *string,
	sortBy *string,
	sortDirection *string,
	page int,
	pageSize int,
) (*InventoryItemPage, error) {
	if !businessYearPattern.MatchString(businessYear) {
		return nil, fmt.Errorf("businessYear must contain only digits")
	}
	if page < 1 {
		return nil, fmt.Errorf("page must be at least 1")
	}
	if pageSize < 1 || pageSize > 10000 {
		return nil, fmt.Errorf("pageSize must be between 1 and 10000")
	}
	orderBy, err := inventoryItemOrderBy(sortBy, sortDirection)
	if err != nil {
		return nil, err
	}
	return repository.searchLowStockInventoryItems(
		ctx, fmt.Sprintf("BIRO%s3", businessYear), fmt.Sprintf("BIRO%s5", businessYear),
		inventoryItemCode, inventoryItemName, orderBy, page, pageSize,
	)
}

func inventoryStockJoin(receiptDatabase string) string {
	return fmt.Sprintf(`LEFT JOIN (
			SELECT item.Artikel AS ProductCode, COUNT(DISTINCT receipt.RecNo) AS GoodsReceiptCount,
			       SUM(COALESCE(item.Kolicina, 0)) AS CurrentStock
			FROM [%s].[dbo].[DobavaSpecifikacija] item
			INNER JOIN [%s].[dbo].[Dobava] receipt
				ON receipt.Stevilka = item.Stevilka
				AND ISNULL(receipt.MPO, '') = ISNULL(item.MPO, '')
			WHERE ISNULL(item.Deleted, 0) = 0
			GROUP BY item.Artikel
		) stock ON stock.ProductCode = inventory.Artikel`, receiptDatabase, receiptDatabase)
}

func (repository *InventoryItemRepository) searchLowStockInventoryItems(
	ctx context.Context,
	inventoryDatabase string,
	receiptDatabase string,
	inventoryItemCode *string,
	inventoryItemName *string,
	orderBy string,
	page int,
	pageSize int,
) (*InventoryItemPage, error) {
	arguments := []any{
		sql.Named("inventoryItemCode", lib.OptionalLikePattern(inventoryItemCode)),
		sql.Named("inventoryItemName", lib.WordsLikePattern(inventoryItemName)),
	}
	fromAndFilters := fmt.Sprintf(`
		FROM [%s].[dbo].[ArtikelNabava] inventory
		%s
		WHERE (@inventoryItemCode = '' OR inventory.Artikel LIKE @inventoryItemCode ESCAPE '\')
		  AND (@inventoryItemName = '' OR inventory.Opis LIKE @inventoryItemName ESCAPE '\')
		  AND inventory.MinimalnaZaloga > 0
		  AND COALESCE(stock.CurrentStock, 0) <= inventory.MinimalnaZaloga * 1.2`,
		inventoryDatabase, inventoryStockJoin(receiptDatabase))

	var totalCount int
	if err := repository.database.QueryRowContext(ctx,
		"SELECT COUNT(*) "+fromAndFilters, arguments...).Scan(&totalCount); err != nil {
		return nil, fmt.Errorf("count inventory items near minimum stock: %w", err)
	}

	arguments = append(arguments,
		sql.Named("offset", (page-1)*pageSize),
		sql.Named("pageSize", pageSize),
	)
	rows, err := repository.database.QueryContext(ctx, fmt.Sprintf(`
		SELECT inventory.RecNo, inventory.Artikel, inventory.Opis, inventory.Enota,
		       inventory.MinimalnaZaloga, COALESCE(stock.CurrentStock, 0), COALESCE(stock.GoodsReceiptCount, 0) AS GoodsReceiptCount
		%s
		ORDER BY %s
		OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY`, fromAndFilters, orderBy), arguments...)
	if err != nil {
		return nil, fmt.Errorf("search inventory items near minimum stock: %w", err)
	}
	defer rows.Close()

	items := make([]*InventoryItem, 0)
	for rows.Next() {
		item := &InventoryItem{}
		if err := rows.Scan(&item.ID, &item.ProductCode, &item.Name, &item.Unit,
			&item.MinimumStockLevel, &item.CurrentStock, &item.GoodsReceiptCount); err != nil {
			return nil, fmt.Errorf("scan inventory item near minimum stock: %w", err)
		}
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("read inventory items near minimum stock: %w", err)
	}
	totalPages := 0
	if totalCount > 0 {
		totalPages = (totalCount + pageSize - 1) / pageSize
	}
	return &InventoryItemPage{Items: items, TotalCount: totalCount, Page: page,
		PageSize: pageSize, TotalPages: totalPages}, nil
}

func (repository *InventoryItemRepository) searchInventoryItems(
	ctx context.Context,
	databaseName string,
	receiptDatabase string,
	arguments []any,
	orderBy string,
	page int,
	pageSize int,
) (*InventoryItemPage, error) {
	var totalCount int
	err := repository.database.QueryRowContext(ctx, fmt.Sprintf(`
		SELECT COUNT(*)
		FROM [%s].[dbo].[ArtikelNabava]
		WHERE (@inventoryItemCode = '' OR Artikel LIKE @inventoryItemCode ESCAPE '\')
		  AND (@inventoryItemName = '' OR Opis LIKE @inventoryItemName ESCAPE '\')`, databaseName),
		arguments...,
	).Scan(&totalCount)
	if err != nil {
		return nil, fmt.Errorf("count inventory items: %w", err)
	}

	arguments = append(arguments,
		sql.Named("offset", (page-1)*pageSize),
		sql.Named("pageSize", pageSize),
	)
	rows, err := repository.database.QueryContext(ctx, fmt.Sprintf(`
		SELECT RecNo, Artikel, Opis, Enota, MinimalnaZaloga, COALESCE(stock.GoodsReceiptCount, 0) AS GoodsReceiptCount
		FROM [%s].[dbo].[ArtikelNabava] inventory
		%s
		WHERE (@inventoryItemCode = '' OR Artikel LIKE @inventoryItemCode ESCAPE '\')
		  AND (@inventoryItemName = '' OR Opis LIKE @inventoryItemName ESCAPE '\')
		ORDER BY %s
		OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY`, databaseName, inventoryStockJoin(receiptDatabase), orderBy),
		arguments...,
	)
	if err != nil {
		return nil, fmt.Errorf("search inventory items: %w", err)
	}
	defer rows.Close()

	items, err := scanInventoryItems(rows)
	if err != nil {
		return nil, err
	}

	totalPages := 0
	if totalCount > 0 {
		totalPages = (totalCount + pageSize - 1) / pageSize
	}
	return &InventoryItemPage{
		Items: items, TotalCount: totalCount, Page: page,
		PageSize: pageSize, TotalPages: totalPages,
	}, nil
}

func (repository *InventoryItemRepository) searchInventoryItemsBySimilarity(
	ctx context.Context,
	databaseName string,
	receiptDatabase string,
	arguments []any,
	orderBy string,
	similarName string,
	maximumDistance int,
	hasExplicitSort bool,
	page int,
	pageSize int,
) (*InventoryItemPage, error) {
	arguments = append(arguments,
		sql.Named("similarName", similarName),
		sql.Named("maximumDistance", maximumDistance),
	)
	similarityFilters := `
		CROSS APPLY (VALUES (
			LOWER(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
				LTRIM(RTRIM(@similarName)), ' ', ''), '-', ''), '_', ''), '.', ''), '/', ''), '\', '')),
			LOWER(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
				LTRIM(RTRIM(Opis)), ' ', ''), '-', ''), '_', ''), '.', ''), '/', ''), '\', ''))
		)) AS Normalized(SearchName, ProductName)
		CROSS APPLY (VALUES (EDIT_DISTANCE(
			Normalized.SearchName, Normalized.ProductName, @maximumDistance + 1
		))) AS Similarity(Distance)
		WHERE (@inventoryItemCode = '' OR Artikel LIKE @inventoryItemCode ESCAPE '\')
		  AND (@inventoryItemName = '' OR Opis LIKE @inventoryItemName ESCAPE '\')
		  AND Opis IS NOT NULL
		  AND Similarity.Distance <= @maximumDistance`

	var totalCount int
	err := repository.database.QueryRowContext(ctx,
		fmt.Sprintf("USE [%s]; SELECT COUNT(*) FROM [dbo].[ArtikelNabava] %s", databaseName, similarityFilters),
		arguments...,
	).Scan(&totalCount)
	if err != nil {
		return nil, fmt.Errorf("count similar inventory items: %w", err)
	}

	resultOrderBy := "Similarity.Distance, Artikel, RecNo"
	if hasExplicitSort {
		resultOrderBy = orderBy
	}
	arguments = append(arguments,
		sql.Named("offset", (page-1)*pageSize),
		sql.Named("pageSize", pageSize),
	)
	rows, err := repository.database.QueryContext(ctx, fmt.Sprintf(`
		USE [%s];
		SELECT RecNo, Artikel, Opis, Enota, MinimalnaZaloga, COALESCE(stock.GoodsReceiptCount, 0) AS GoodsReceiptCount
		FROM [dbo].[ArtikelNabava] inventory
		%s
		%s
		ORDER BY %s
		OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY`,
		databaseName, inventoryStockJoin(receiptDatabase), similarityFilters, resultOrderBy), arguments...)
	if err != nil {
		return nil, fmt.Errorf("search similar inventory items: %w", err)
	}
	defer rows.Close()

	items, err := scanInventoryItems(rows)
	if err != nil {
		return nil, err
	}
	totalPages := 0
	if totalCount > 0 {
		totalPages = (totalCount + pageSize - 1) / pageSize
	}
	return &InventoryItemPage{Items: items, TotalCount: totalCount, Page: page,
		PageSize: pageSize, TotalPages: totalPages}, nil
}

func scanInventoryItems(rows *sql.Rows) ([]*InventoryItem, error) {
	items := make([]*InventoryItem, 0)
	for rows.Next() {
		item := &InventoryItem{}
		if err := rows.Scan(&item.ID, &item.ProductCode, &item.Name, &item.Unit,
			&item.MinimumStockLevel, &item.GoodsReceiptCount); err != nil {
			return nil, fmt.Errorf("scan inventory item: %w", err)
		}
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("read inventory items: %w", err)
	}
	return items, nil
}

func inventoryItemOrderBy(sortBy *string, sortDirection *string) (string, error) {
	if sortBy == nil && sortDirection == nil {
		return "Artikel, RecNo", nil
	}
	if sortBy == nil || sortDirection == nil {
		return "", fmt.Errorf("sortBy and sortDirection must be provided together")
	}

	columns := map[string]string{
		"inventoryItemCode": "Artikel",
		"name":              "Opis",
		"unit":              "Enota",
		"minimumStockLevel": "MinimalnaZaloga",
		"goodsReceiptCount": "GoodsReceiptCount",
	}
	column, ok := columns[*sortBy]
	if !ok {
		return "", fmt.Errorf("invalid inventory item sort column %q", *sortBy)
	}
	direction := strings.ToUpper(*sortDirection)
	if direction != "ASC" && direction != "DESC" {
		return "", fmt.Errorf("sortDirection must be asc or desc")
	}
	return column + " " + direction + ", RecNo " + direction, nil
}
