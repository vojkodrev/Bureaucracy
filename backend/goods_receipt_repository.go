package main

import (
	"context"
	"database/sql"
	"fmt"
	"math"
	"strconv"
	"strings"
	"time"

	"bureaucracy/backend/graph/model"
	"bureaucracy/backend/lib"
	"github.com/google/uuid"
)

type GoodsReceiptRepository struct{ database *sql.DB }

func NewGoodsReceiptRepository(database *sql.DB) *GoodsReceiptRepository {
	return &GoodsReceiptRepository{database: database}
}

func (repository *GoodsReceiptRepository) ItemCounts(
	ctx context.Context,
	businessYear string,
	inventoryItemCodes []string,
) ([]*InventoryItemGoodsReceiptCount, error) {
	if !businessYearPattern.MatchString(businessYear) {
		return nil, fmt.Errorf("businessYear must contain only digits")
	}

	uniqueCodes := make([]string, 0, len(inventoryItemCodes))
	seenCodes := make(map[string]struct{}, len(inventoryItemCodes))
	for _, inventoryItemCode := range inventoryItemCodes {
		inventoryItemCode = strings.TrimSpace(inventoryItemCode)
		if inventoryItemCode == "" {
			continue
		}
		if _, exists := seenCodes[inventoryItemCode]; exists {
			continue
		}
		seenCodes[inventoryItemCode] = struct{}{}
		uniqueCodes = append(uniqueCodes, inventoryItemCode)
	}
	if len(uniqueCodes) == 0 {
		return []*InventoryItemGoodsReceiptCount{}, nil
	}
	if len(uniqueCodes) > 10000 {
		return nil, fmt.Errorf("inventoryItemCodes must contain at most 10000 values")
	}

	parameters := make([]string, len(uniqueCodes))
	arguments := make([]any, len(uniqueCodes))
	for index, inventoryItemCode := range uniqueCodes {
		parameterName := fmt.Sprintf("inventoryItemCode%d", index)
		parameters[index] = "@" + parameterName
		arguments[index] = sql.Named(parameterName, inventoryItemCode)
	}

	receiptDatabase := fmt.Sprintf("BIRO%s5", businessYear)
	rows, err := repository.database.QueryContext(ctx, fmt.Sprintf(`
		SELECT ds.Artikel, COUNT(DISTINCT d.RecNo)
		FROM [%s].[dbo].[DobavaSpecifikacija] ds
		INNER JOIN [%s].[dbo].[Dobava] d
			ON d.Stevilka = ds.Stevilka
			AND ISNULL(d.MPO, '') = ISNULL(ds.MPO, '')
		WHERE ds.Artikel IN (%s)
		  AND ISNULL(ds.Deleted, 0) = 0
		GROUP BY ds.Artikel`, receiptDatabase, receiptDatabase, strings.Join(parameters, ", ")), arguments...)
	if err != nil {
		return nil, fmt.Errorf("count inventory item goods receipts: %w", err)
	}
	defer rows.Close()

	counts := make([]*InventoryItemGoodsReceiptCount, 0, len(uniqueCodes))
	for rows.Next() {
		count := &InventoryItemGoodsReceiptCount{}
		if err := rows.Scan(&count.ProductCode, &count.GoodsReceiptCount); err != nil {
			return nil, fmt.Errorf("scan inventory item goods receipt count: %w", err)
		}
		counts = append(counts, count)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("read inventory item goods receipt counts: %w", err)
	}
	return counts, nil
}

func (repository *GoodsReceiptRepository) Search(
	ctx context.Context,
	businessYear string,
	receiptNumber *string,
	inventoryItemCode *string,
	inventoryItemName *string,
	receivedFrom *time.Time,
	receivedTo *time.Time,
	sortBy *string,
	sortDirection *string,
	page int,
	pageSize int,
	includeItems bool,
) (*GoodsReceiptPage, error) {
	if !businessYearPattern.MatchString(businessYear) {
		return nil, fmt.Errorf("businessYear must contain only digits")
	}
	if page < 1 {
		return nil, fmt.Errorf("page must be at least 1")
	}
	if pageSize < 1 || pageSize > 10000 {
		return nil, fmt.Errorf("pageSize must be between 1 and 10000")
	}
	if receivedFrom != nil && receivedTo != nil && receivedFrom.After(*receivedTo) {
		return nil, fmt.Errorf("receivedFrom must not be after receivedTo")
	}
	orderBy, err := goodsReceiptOrderBy(sortBy, sortDirection)
	if err != nil {
		return nil, err
	}

	receiptDatabase := fmt.Sprintf("BIRO%s5", businessYear)
	inventoryDatabase := fmt.Sprintf("BIRO%s3", businessYear)
	arguments := []any{
		sql.Named("receiptNumber", lib.OptionalLikePattern(receiptNumber)),
		sql.Named("inventoryItemCode", lib.OptionalLikePattern(inventoryItemCode)),
		sql.Named("inventoryItemName", lib.WordsLikePattern(inventoryItemName)),
		sql.Named("receivedFrom", nullableTime(receivedFrom)),
		sql.Named("receivedTo", nullableTime(receivedTo)),
	}
	filters := fmt.Sprintf(`
		WHERE (@receiptNumber = '' OR d.Stevilka LIKE @receiptNumber ESCAPE '\')
		  AND (@receivedFrom IS NULL OR d.Datum >= @receivedFrom)
		  AND (@receivedTo IS NULL OR d.Datum < DATEADD(day, 1, @receivedTo))
		  AND ((@inventoryItemCode = '' AND @inventoryItemName = '') OR EXISTS (
		      SELECT 1
		      FROM [%s].[dbo].[DobavaSpecifikacija] ds
		      LEFT JOIN [%s].[dbo].[ArtikelNabava] inventory ON inventory.Artikel = ds.Artikel
		      WHERE ds.Stevilka = d.Stevilka
		        AND ISNULL(ds.MPO, '') = ISNULL(d.MPO, '')
		        AND ISNULL(ds.Deleted, 0) = 0
		        AND (@inventoryItemCode = '' OR ds.Artikel LIKE @inventoryItemCode ESCAPE '\')
		        AND (@inventoryItemName = '' OR inventory.Opis LIKE @inventoryItemName ESCAPE '\')
		  ))`, receiptDatabase, inventoryDatabase)

	var totalCount int
	err = repository.database.QueryRowContext(ctx, fmt.Sprintf(`
		SELECT COUNT(*) FROM [%s].[dbo].[Dobava] d %s`, receiptDatabase, filters), arguments...).Scan(&totalCount)
	if err != nil {
		return nil, fmt.Errorf("count goods receipts: %w", err)
	}

	arguments = append(arguments, sql.Named("offset", (page-1)*pageSize), sql.Named("pageSize", pageSize))
	itemColumns := ""
	itemJoins := ""
	itemOrder := ""
	if includeItems {
		itemColumns = ", ds.RecNo, ds.Artikel, inventory.Opis, inventory.Enota, ds.Kolicina"
		itemJoins = fmt.Sprintf(`
			LEFT JOIN [%s].[dbo].[DobavaSpecifikacija] ds
				ON ds.Stevilka = COALESCE(d.Stevilka, '')
				AND ISNULL(ds.MPO, '') = ISNULL(d.MPO, '')
				AND ISNULL(ds.Deleted, 0) = 0
			LEFT JOIN [%s].[dbo].[ArtikelNabava] inventory ON inventory.Artikel = ds.Artikel
			LEFT JOIN [Bureaucracy].[dbo].[goods_receipt_item_details] details
				ON details.business_year_id = @businessYearID
				AND details.goods_receipt_item_id = ds.RecNo`, receiptDatabase, inventoryDatabase)
		itemOrder = ", COALESCE(details.sequence, ds.RecNo), ds.RecNo"
		arguments = append(arguments, sql.Named("businessYearID", businessYear))
	}

	rows, err := repository.database.QueryContext(ctx, fmt.Sprintf(`
		WITH ReceiptPage AS (
			SELECT d.RecNo, d.Stevilka, d.Datum, d.Skladisce, d.Prevzemnik, d.Prevzel, d.MPO
			FROM [%s].[dbo].[Dobava] d
			%s
			ORDER BY %s
			OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY
		)
		SELECT d.RecNo, COALESCE(d.Stevilka, ''), d.Datum, NULLIF(LTRIM(RTRIM(d.Skladisce)), ''),
		       COALESCE(NULLIF(LTRIM(RTRIM(d.Prevzemnik)), ''), NULLIF(LTRIM(RTRIM(d.Prevzel)), ''))%s
		FROM ReceiptPage d
		%s
		ORDER BY %s%s`, receiptDatabase, filters, orderBy, itemColumns, itemJoins, orderBy, itemOrder), arguments...)
	if err != nil {
		return nil, fmt.Errorf("search goods receipts: %w", err)
	}
	defer rows.Close()

	receipts := make([]*GoodsReceipt, 0)
	var header GoodsReceipt
	var item GoodsReceiptItem
	var itemID sql.Null[int]
	destinations := []any{&header.ID, &header.ReceiptNumber, &header.ReceiptDate, &header.Storage, &header.ReceivedBy}
	if includeItems {
		destinations = append(destinations, &itemID, &item.ProductCode, &item.ProductName, &item.Unit, &item.Quantity)
	}

	var receipt *GoodsReceipt
	for rows.Next() {
		if err := rows.Scan(destinations...); err != nil {
			return nil, fmt.Errorf("scan goods receipt: %w", err)
		}
		if receipt == nil || receipt.ID != header.ID {
			newReceipt := header
			newReceipt.Items = make([]*GoodsReceiptItem, 0)
			receipt = &newReceipt
			receipts = append(receipts, receipt)
		}
		if itemID.Valid {
			newItem := item
			newItem.ID = itemID.V
			newItem.Photos = make([]*GoodsReceiptItemPhoto, 0)
			receipt.Items = append(receipt.Items, &newItem)
		}
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("read goods receipts: %w", err)
	}

	totalPages := 0
	if totalCount > 0 {
		totalPages = (totalCount + pageSize - 1) / pageSize
	}
	return &GoodsReceiptPage{GoodsReceipts: receipts, TotalCount: totalCount, Page: page, PageSize: pageSize, TotalPages: totalPages}, nil
}

func (repository *GoodsReceiptRepository) GetByNumber(ctx context.Context, businessYear string, receiptNumber string) (*GoodsReceipt, error) {
	if !businessYearPattern.MatchString(businessYear) {
		return nil, fmt.Errorf("businessYear must contain only digits")
	}
	receiptNumber = strings.TrimSpace(receiptNumber)
	if receiptNumber == "" {
		return nil, fmt.Errorf("receiptNumber is required")
	}
	receiptDatabase := fmt.Sprintf("BIRO%s5", businessYear)
	inventoryDatabase := fmt.Sprintf("BIRO%s3", businessYear)
	receipt := &GoodsReceipt{Items: make([]*GoodsReceiptItem, 0)}
	var mpo *string
	err := repository.database.QueryRowContext(ctx, fmt.Sprintf(`
		SELECT TOP 1 RecNo, COALESCE(Stevilka, ''), Datum, NULLIF(LTRIM(RTRIM(Skladisce)), ''),
		       COALESCE(NULLIF(LTRIM(RTRIM(Prevzemnik)), ''), NULLIF(LTRIM(RTRIM(Prevzel)), '')), MPO
		FROM [%s].[dbo].[Dobava] WHERE Stevilka=@receiptNumber ORDER BY RecNo DESC`, receiptDatabase),
		sql.Named("receiptNumber", receiptNumber)).Scan(&receipt.ID, &receipt.ReceiptNumber, &receipt.ReceiptDate, &receipt.Storage, &receipt.ReceivedBy, &mpo)
	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("get goods receipt: %w", err)
	}
	rows, err := repository.database.QueryContext(ctx, fmt.Sprintf(`
		SELECT ds.RecNo, ds.Artikel, inventory.Opis, inventory.Enota, ds.Kolicina
		FROM [%s].[dbo].[DobavaSpecifikacija] ds
		LEFT JOIN [%s].[dbo].[ArtikelNabava] inventory ON inventory.Artikel=ds.Artikel
		LEFT JOIN [Bureaucracy].[dbo].[goods_receipt_item_details] details
			ON details.business_year_id=@businessYearID
			AND details.goods_receipt_item_id=ds.RecNo
		WHERE ds.Stevilka=@receiptNumber AND ISNULL(ds.MPO, '')=ISNULL(@mpo, '') AND ISNULL(ds.Deleted, 0)=0
		ORDER BY COALESCE(details.sequence, ds.RecNo), ds.RecNo`, receiptDatabase, inventoryDatabase),
		sql.Named("businessYearID", businessYear), sql.Named("receiptNumber", receiptNumber), sql.Named("mpo", mpo))
	if err != nil {
		return nil, fmt.Errorf("get goods receipt items: %w", err)
	}
	defer rows.Close()
	for rows.Next() {
		item := &GoodsReceiptItem{Photos: make([]*GoodsReceiptItemPhoto, 0)}
		if err := rows.Scan(&item.ID, &item.ProductCode, &item.ProductName, &item.Unit, &item.Quantity); err != nil {
			return nil, fmt.Errorf("scan goods receipt item: %w", err)
		}
		receipt.Items = append(receipt.Items, item)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("read goods receipt items: %w", err)
	}
	businessYearID, err := strconv.Atoi(businessYear)
	if err != nil {
		return nil, fmt.Errorf("invalid business year ID: %w", err)
	}
	if err := repository.loadItemPhotos(ctx, receiptDatabase, businessYearID, receiptNumber, mpo, receipt.Items); err != nil {
		return nil, err
	}
	return receipt, nil
}

func (repository *GoodsReceiptRepository) loadItemPhotos(
	ctx context.Context,
	receiptDatabase string,
	businessYearID int,
	receiptNumber string,
	mpo *string,
	items []*GoodsReceiptItem,
) error {
	if len(items) == 0 {
		return nil
	}
	rows, err := repository.database.QueryContext(ctx, fmt.Sprintf(`
		SELECT photo.goods_receipt_item_id, CONVERT(nvarchar(36), photo.file_id)
		FROM [%s].[dbo].[DobavaSpecifikacija] ds
		INNER JOIN [Bureaucracy].[dbo].[goods_receipt_item_photos] photo
			ON photo.business_year_id=@businessYearID AND photo.goods_receipt_item_id=ds.RecNo
		WHERE ds.Stevilka=@receiptNumber AND ISNULL(ds.MPO, '')=ISNULL(@mpo, '') AND ISNULL(ds.Deleted, 0)=0
		ORDER BY photo.goods_receipt_item_id, photo.created_at, photo.file_id`, receiptDatabase),
		sql.Named("businessYearID", businessYearID), sql.Named("receiptNumber", receiptNumber), sql.Named("mpo", mpo))
	if err != nil {
		return fmt.Errorf("get goods receipt item photos: %w", err)
	}
	defer rows.Close()

	photosByItemID := make(map[int][]*GoodsReceiptItemPhoto)
	for rows.Next() {
		var itemID int
		photo := &GoodsReceiptItemPhoto{}
		if err := rows.Scan(&itemID, &photo.FileID); err != nil {
			return fmt.Errorf("scan goods receipt item photo: %w", err)
		}
		photosByItemID[itemID] = append(photosByItemID[itemID], photo)
	}
	if err := rows.Err(); err != nil {
		return fmt.Errorf("read goods receipt item photos: %w", err)
	}
	for _, item := range items {
		item.Photos = append(item.Photos, photosByItemID[item.ID]...)
	}
	return nil
}

func (repository *GoodsReceiptRepository) LatestInventoryItemPhotos(
	ctx context.Context,
	businessYear string,
	inventoryItemCode string,
) ([]*GoodsReceiptItemPhoto, error) {
	if !businessYearPattern.MatchString(businessYear) {
		return nil, fmt.Errorf("businessYear must contain only digits")
	}
	inventoryItemCode = strings.TrimSpace(inventoryItemCode)
	if inventoryItemCode == "" {
		return nil, fmt.Errorf("inventoryItemCode is required")
	}
	businessYearID, err := strconv.Atoi(businessYear)
	if err != nil {
		return nil, fmt.Errorf("invalid business year ID: %w", err)
	}
	receiptDatabase := fmt.Sprintf("BIRO%s5", businessYear)
	rows, err := repository.database.QueryContext(ctx, fmt.Sprintf(`
		WITH LatestReceipt AS (
			SELECT TOP (1) d.Stevilka, d.MPO
			FROM [Bureaucracy].[dbo].[goods_receipt_item_photos] candidatePhoto
			INNER JOIN [%s].[dbo].[DobavaSpecifikacija] candidateItem
				ON candidateItem.RecNo = candidatePhoto.goods_receipt_item_id
			INNER JOIN [%s].[dbo].[Dobava] d
				ON d.Stevilka = candidateItem.Stevilka
				AND ISNULL(d.MPO, '') = ISNULL(candidateItem.MPO, '')
			WHERE candidatePhoto.business_year_id = @businessYearID
			  AND ISNULL(candidateItem.Deleted, 0) = 0
			  AND candidateItem.Artikel = @inventoryItemCode
			  AND candidateItem.Kolicina > 0
			ORDER BY d.Datum DESC, d.RecNo DESC
		)
		SELECT CONVERT(nvarchar(36), photo.file_id)
		FROM LatestReceipt receipt
		INNER JOIN [%s].[dbo].[DobavaSpecifikacija] item
			ON item.Stevilka = receipt.Stevilka
			AND ISNULL(item.MPO, '') = ISNULL(receipt.MPO, '')
		INNER JOIN [Bureaucracy].[dbo].[goods_receipt_item_photos] photo
			ON photo.business_year_id = @businessYearID
			AND photo.goods_receipt_item_id = item.RecNo
		WHERE ISNULL(item.Deleted, 0) = 0
		  AND item.Artikel = @inventoryItemCode
		  AND item.Kolicina > 0
		ORDER BY photo.created_at, photo.file_id`,
		receiptDatabase, receiptDatabase, receiptDatabase),
		sql.Named("businessYearID", businessYearID),
		sql.Named("inventoryItemCode", inventoryItemCode))
	if err != nil {
		return nil, fmt.Errorf("get latest inventory item photos: %w", err)
	}
	defer rows.Close()

	photos := make([]*GoodsReceiptItemPhoto, 0)
	for rows.Next() {
		photo := &GoodsReceiptItemPhoto{}
		if err := rows.Scan(&photo.FileID); err != nil {
			return nil, fmt.Errorf("scan latest inventory item photo: %w", err)
		}
		photos = append(photos, photo)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("read latest inventory item photos: %w", err)
	}
	return photos, nil
}

func (repository *GoodsReceiptRepository) Save(ctx context.Context, businessYear string, input model.GoodsReceiptInput) (*GoodsReceipt, error) {
	if !businessYearPattern.MatchString(businessYear) {
		return nil, fmt.Errorf("businessYear must contain only digits")
	}
	input.ReceiptNumber = strings.TrimSpace(input.ReceiptNumber)
	input.Storage = trimmedProductString(input.Storage)
	input.ReceivedBy = strings.TrimSpace(input.ReceivedBy)
	if input.ReceiptNumber == "" || len([]rune(input.ReceiptNumber)) > 10 {
		return nil, fmt.Errorf("receiptNumber is required and must be at most 10 characters")
	}
	if input.Storage == nil || len([]rune(*input.Storage)) > 1 {
		return nil, fmt.Errorf("storage is required and must be at most one character")
	}
	if input.ReceivedBy == "" || len([]rune(input.ReceivedBy)) > 30 {
		return nil, fmt.Errorf("receivedBy is required and must be at most 30 characters")
	}
	for _, item := range input.Items {
		item.ProductCode = strings.TrimSpace(item.ProductCode)
		if item.ProductCode == "" || len([]rune(item.ProductCode)) > 25 {
			return nil, fmt.Errorf("each item must have a product code of at most 25 characters")
		}
		if item.Quantity == 0 || math.IsNaN(item.Quantity) || math.IsInf(item.Quantity, 0) {
			return nil, fmt.Errorf("each item quantity must be a non-zero number")
		}
		seenPhotos := make(map[uuid.UUID]bool, len(item.PhotoFileIds))
		for _, fileID := range item.PhotoFileIds {
			parsedFileID, parseErr := uuid.Parse(fileID)
			if parseErr != nil {
				return nil, fmt.Errorf("invalid goods receipt photo file ID")
			}
			if seenPhotos[parsedFileID] {
				return nil, fmt.Errorf("duplicate goods receipt photo file ID")
			}
			seenPhotos[parsedFileID] = true
		}
	}
	businessYearID, err := strconv.Atoi(businessYear)
	if err != nil {
		return nil, fmt.Errorf("invalid business year ID: %w", err)
	}
	databaseName := fmt.Sprintf("BIRO%s5", businessYear)
	tx, err := repository.database.BeginTx(ctx, nil)
	if err != nil {
		return nil, fmt.Errorf("begin goods receipt save: %w", err)
	}
	defer tx.Rollback()
	var mpo *string
	oldReceiptNumber := input.ReceiptNumber
	if input.ID != nil && *input.ID > 0 {
		err = tx.QueryRowContext(
			ctx,
			fmt.Sprintf(`
				SELECT COALESCE(Stevilka, ''), MPO
				FROM [%s].[dbo].[Dobava] WITH (UPDLOCK, HOLDLOCK)
				WHERE RecNo=@id`, databaseName),
			sql.Named("id", *input.ID),
		).Scan(&oldReceiptNumber, &mpo)
		if err == sql.ErrNoRows {
			return nil, fmt.Errorf("goods receipt RecNo %d was not found", *input.ID)
		}
		if err != nil {
			return nil, fmt.Errorf("get goods receipt before update: %w", err)
		}
		_, err = tx.ExecContext(
			ctx,
			fmt.Sprintf(`UPDATE [%s].[dbo].[Dobava]
				SET Stevilka=@number, Datum=@date,
				    Skladisce=@storage, Prevzemnik=@receivedBy
				WHERE RecNo=@id`, databaseName),
			sql.Named("number", input.ReceiptNumber),
			sql.Named("date", input.ReceiptDate),
			sql.Named("storage", input.Storage),
			sql.Named("receivedBy", input.ReceivedBy),
			sql.Named("id", *input.ID),
		)
	} else {
		_, err = tx.ExecContext(
			ctx,
			fmt.Sprintf(`INSERT INTO [%s].[dbo].[Dobava]
				(Stevilka, Datum, Skladisce, Prevzemnik)
				VALUES (@number,@date,@storage,@receivedBy)`, databaseName),
			sql.Named("number", input.ReceiptNumber),
			sql.Named("date", input.ReceiptDate),
			sql.Named("storage", input.Storage),
			sql.Named("receivedBy", input.ReceivedBy),
		)
	}
	if err != nil {
		return nil, fmt.Errorf("save goods receipt header: %w", err)
	}
	if _, err = tx.ExecContext(ctx, `CREATE TABLE #SavedGoodsReceiptItems (RecNo int NOT NULL PRIMARY KEY)`); err != nil {
		return nil, fmt.Errorf("prepare goods receipt items: %w", err)
	}
	if _, err = tx.ExecContext(ctx, `CREATE TABLE #SavedGoodsReceiptPhotos (FileID uniqueidentifier NOT NULL PRIMARY KEY)`); err != nil {
		return nil, fmt.Errorf("prepare goods receipt photos: %w", err)
	}
	for index, item := range input.Items {
		itemID := 0
		if item.ID != nil && *item.ID > 0 {
			itemID = *item.ID
			result, updateErr := tx.ExecContext(ctx, fmt.Sprintf(`UPDATE [%s].[dbo].[DobavaSpecifikacija]
				SET Stevilka=@number,MPO=@mpo,Artikel=@code,Datum=@date,Kolicina=@quantity,Deleted=0
				WHERE RecNo=@id AND Stevilka IN (@oldNumber,@number)`, databaseName),
				sql.Named("id", itemID), sql.Named("oldNumber", oldReceiptNumber), sql.Named("number", input.ReceiptNumber),
				sql.Named("mpo", mpo), sql.Named("code", item.ProductCode), sql.Named("date", input.ReceiptDate), sql.Named("quantity", item.Quantity))
			if updateErr != nil {
				return nil, fmt.Errorf("update goods receipt item %d: %w", index+1, updateErr)
			}
			affected, affectedErr := result.RowsAffected()
			if affectedErr != nil || affected != 1 {
				return nil, fmt.Errorf("goods receipt item RecNo %d was not found", itemID)
			}
		} else {
			err = tx.QueryRowContext(ctx, fmt.Sprintf(`INSERT INTO [%s].[dbo].[DobavaSpecifikacija]
				(Stevilka,MPO,Artikel,Datum,Kolicina,Deleted)
				OUTPUT INSERTED.RecNo VALUES (@number,@mpo,@code,@date,@quantity,0)`, databaseName),
				sql.Named("number", input.ReceiptNumber), sql.Named("mpo", mpo), sql.Named("code", item.ProductCode),
				sql.Named("date", input.ReceiptDate), sql.Named("quantity", item.Quantity)).Scan(&itemID)
			if err != nil {
				return nil, fmt.Errorf("insert goods receipt item %d: %w", index+1, err)
			}
		}
		if _, err = tx.ExecContext(ctx, `INSERT INTO #SavedGoodsReceiptItems (RecNo) VALUES (@id)`, sql.Named("id", itemID)); err != nil {
			return nil, fmt.Errorf("retain goods receipt item %d: %w", index+1, err)
		}
		if _, err = tx.ExecContext(ctx, `UPDATE [Bureaucracy].[dbo].[goods_receipt_item_details]
			SET sequence=@sequence
			WHERE business_year_id=@businessYearID AND goods_receipt_item_id=@itemID
			IF @@ROWCOUNT=0
				INSERT INTO [Bureaucracy].[dbo].[goods_receipt_item_details]
					(business_year_id,goods_receipt_item_id,sequence)
				VALUES (@businessYearID,@itemID,@sequence)`,
			sql.Named("businessYearID", businessYearID), sql.Named("itemID", itemID), sql.Named("sequence", index+1)); err != nil {
			return nil, fmt.Errorf("save goods receipt item %d details: %w", index+1, err)
		}
		for _, fileID := range item.PhotoFileIds {
			var available int
			err = tx.QueryRowContext(ctx, `SELECT COUNT(*)
				FROM [Bureaucracy].[dbo].[file_storage] stored
				LEFT JOIN [Bureaucracy].[dbo].[goods_receipt_item_photos] photo ON photo.file_id=stored.id
				WHERE stored.id=@fileID AND (
					photo.file_id IS NULL OR
					(photo.business_year_id=@businessYearID AND photo.goods_receipt_item_id=@itemID)
				)`, sql.Named("fileID", fileID), sql.Named("businessYearID", businessYearID), sql.Named("itemID", itemID)).Scan(&available)
			if err != nil {
				return nil, fmt.Errorf("check goods receipt photo file: %w", err)
			}
			if available != 1 {
				return nil, fmt.Errorf("goods receipt photo file %s was not found or belongs to another item", fileID)
			}
			if _, err = tx.ExecContext(ctx, `INSERT INTO [Bureaucracy].[dbo].[goods_receipt_item_photos]
				(business_year_id,goods_receipt_item_id,file_id)
				SELECT @businessYearID,@itemID,@fileID
				WHERE NOT EXISTS (SELECT 1 FROM [Bureaucracy].[dbo].[goods_receipt_item_photos] WHERE file_id=@fileID)`,
				sql.Named("businessYearID", businessYearID), sql.Named("itemID", itemID), sql.Named("fileID", fileID)); err != nil {
				return nil, fmt.Errorf("assign goods receipt item photo: %w", err)
			}
			if _, err = tx.ExecContext(ctx, `INSERT INTO #SavedGoodsReceiptPhotos (FileID) VALUES (@fileID)`, sql.Named("fileID", fileID)); err != nil {
				return nil, fmt.Errorf("retain goods receipt item photo: %w", err)
			}
		}
	}
	if input.ID != nil && *input.ID > 0 {
		if _, err = tx.ExecContext(ctx, fmt.Sprintf(`DELETE stored
			FROM [Bureaucracy].[dbo].[file_storage] stored
			INNER JOIN [Bureaucracy].[dbo].[goods_receipt_item_photos] photo ON photo.file_id=stored.id
			INNER JOIN [%s].[dbo].[DobavaSpecifikacija] item ON item.RecNo=photo.goods_receipt_item_id
			WHERE photo.business_year_id=@businessYearID AND item.Stevilka IN (@oldNumber,@number)
			  AND NOT EXISTS (SELECT 1 FROM #SavedGoodsReceiptPhotos saved WHERE saved.FileID=photo.file_id)`, databaseName),
			sql.Named("businessYearID", businessYearID), sql.Named("oldNumber", oldReceiptNumber), sql.Named("number", input.ReceiptNumber)); err != nil {
			return nil, fmt.Errorf("remove stale goods receipt item photos: %w", err)
		}
		if _, err = tx.ExecContext(ctx, fmt.Sprintf(`DELETE details
			FROM [Bureaucracy].[dbo].[goods_receipt_item_details] details
			INNER JOIN [%s].[dbo].[DobavaSpecifikacija] item ON item.RecNo=details.goods_receipt_item_id
			WHERE details.business_year_id=@businessYearID
			  AND item.Stevilka IN (@oldNumber,@number)
			  AND ISNULL(item.MPO,'')=ISNULL(@mpo,'')
			  AND NOT EXISTS (SELECT 1 FROM #SavedGoodsReceiptItems saved WHERE saved.RecNo=item.RecNo)`, databaseName),
			sql.Named("businessYearID", businessYearID), sql.Named("oldNumber", oldReceiptNumber),
			sql.Named("number", input.ReceiptNumber), sql.Named("mpo", mpo)); err != nil {
			return nil, fmt.Errorf("remove stale goods receipt item details: %w", err)
		}
		if _, err = tx.ExecContext(ctx, fmt.Sprintf(`DELETE item FROM [%s].[dbo].[DobavaSpecifikacija] item
			WHERE item.Stevilka IN (@oldNumber,@number) AND ISNULL(item.MPO,'')=ISNULL(@mpo,'')
			  AND NOT EXISTS (SELECT 1 FROM #SavedGoodsReceiptItems saved WHERE saved.RecNo=item.RecNo)`, databaseName),
			sql.Named("oldNumber", oldReceiptNumber), sql.Named("number", input.ReceiptNumber), sql.Named("mpo", mpo)); err != nil {
			return nil, fmt.Errorf("remove stale goods receipt items: %w", err)
		}
	}
	if err = tx.Commit(); err != nil {
		return nil, fmt.Errorf("commit goods receipt: %w", err)
	}
	return repository.GetByNumber(ctx, businessYear, input.ReceiptNumber)
}

func (repository *GoodsReceiptRepository) Delete(ctx context.Context, businessYear string, goodsReceiptID int) error {
	if !businessYearPattern.MatchString(businessYear) {
		return fmt.Errorf("businessYear must contain only digits")
	}
	businessYearID, err := strconv.Atoi(businessYear)
	if err != nil {
		return fmt.Errorf("invalid business year ID: %w", err)
	}
	if goodsReceiptID <= 0 {
		return fmt.Errorf("goodsReceiptId must be positive")
	}

	databaseName := fmt.Sprintf("BIRO%s5", businessYear)
	tx, err := repository.database.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("begin deleting goods receipt: %w", err)
	}
	defer tx.Rollback()

	var receiptNumber, mpo sql.NullString
	var sharedKey bool
	err = tx.QueryRowContext(ctx, fmt.Sprintf(`
		SELECT receipt.Stevilka, receipt.MPO, CASE WHEN EXISTS (
			SELECT 1 FROM [%[1]s].[dbo].[Dobava] other WITH (UPDLOCK, HOLDLOCK)
			WHERE other.Stevilka=receipt.Stevilka AND ISNULL(other.MPO,'')=ISNULL(receipt.MPO,'')
			  AND other.RecNo<>receipt.RecNo
		) THEN 1 ELSE 0 END
		FROM [%[1]s].[dbo].[Dobava] receipt WITH (UPDLOCK, HOLDLOCK)
		WHERE receipt.RecNo=@id`, databaseName), sql.Named("id", goodsReceiptID)).Scan(&receiptNumber, &mpo, &sharedKey)
	if err == sql.ErrNoRows {
		return fmt.Errorf("goods receipt RecNo %d was not found", goodsReceiptID)
	}
	if err != nil {
		return fmt.Errorf("find goods receipt for deletion: %w", err)
	}
	if sharedKey {
		return fmt.Errorf("goods receipt %s cannot be deleted because another receipt shares its item records", receiptNumber.String)
	}

	if _, err := tx.ExecContext(ctx, fmt.Sprintf(`
		DELETE stored
		FROM [Bureaucracy].[dbo].[file_storage] stored
		INNER JOIN [Bureaucracy].[dbo].[goods_receipt_item_photos] photo ON photo.file_id=stored.id
		INNER JOIN [%[1]s].[dbo].[DobavaSpecifikacija] item ON item.RecNo=photo.goods_receipt_item_id
		WHERE photo.business_year_id=@businessYearID AND item.Stevilka=@number AND ISNULL(item.MPO,'')=ISNULL(@mpo,'');

		DELETE details
		FROM [Bureaucracy].[dbo].[goods_receipt_item_details] details
		INNER JOIN [%[1]s].[dbo].[DobavaSpecifikacija] item ON item.RecNo=details.goods_receipt_item_id
		WHERE details.business_year_id=@businessYearID AND item.Stevilka=@number AND ISNULL(item.MPO,'')=ISNULL(@mpo,'');

		DELETE FROM [%[1]s].[dbo].[DobavaSpecifikacija]
		WHERE Stevilka=@number AND ISNULL(MPO,'')=ISNULL(@mpo,'');`, databaseName),
		sql.Named("businessYearID", businessYearID), sql.Named("number", receiptNumber), sql.Named("mpo", mpo)); err != nil {
		return fmt.Errorf("delete goods receipt items and photos: %w", err)
	}

	result, err := tx.ExecContext(ctx, fmt.Sprintf(`
		DELETE FROM [%s].[dbo].[Dobava] WHERE RecNo=@id`, databaseName),
		sql.Named("id", goodsReceiptID))
	if err != nil {
		return fmt.Errorf("delete goods receipt: %w", err)
	}
	affected, err := result.RowsAffected()
	if err != nil {
		return fmt.Errorf("check deleted goods receipt: %w", err)
	}
	if affected != 1 {
		return fmt.Errorf("delete goods receipt RecNo %d affected %d rows", goodsReceiptID, affected)
	}
	if err := tx.Commit(); err != nil {
		return fmt.Errorf("commit goods receipt deletion: %w", err)
	}
	return nil
}

func goodsReceiptOrderBy(sortBy *string, sortDirection *string) (string, error) {
	if sortBy == nil && sortDirection == nil {
		return "d.Datum DESC, d.RecNo DESC", nil
	}
	if sortBy == nil || sortDirection == nil {
		return "", fmt.Errorf("sortBy and sortDirection must be provided together")
	}
	columns := map[string]string{"receiptNumber": "d.Stevilka", "receiptDate": "d.Datum", "receivedBy": "d.Prevzemnik"}
	column, ok := columns[*sortBy]
	if !ok {
		return "", fmt.Errorf("invalid goods receipt sort column %q", *sortBy)
	}
	direction := strings.ToUpper(*sortDirection)
	if direction != "ASC" && direction != "DESC" {
		return "", fmt.Errorf("sortDirection must be asc or desc")
	}
	return column + " " + direction + ", d.RecNo " + direction, nil
}
