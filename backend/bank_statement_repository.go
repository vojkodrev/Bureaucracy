package main

import (
	"context"
	"database/sql"
	"fmt"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"bureaucracy/backend/graph/model"
	"bureaucracy/backend/lib"
)

type BankStatementRepository struct {
	database *sql.DB
}

func (repository *BankStatementRepository) ListTransactionTypes(ctx context.Context, businessYear string) ([]*BankTransactionType, error) {
	if !businessYearPattern.MatchString(businessYear) {
		return nil, fmt.Errorf("businessYear must contain only digits")
	}
	databaseName := fmt.Sprintf("BIRO%s1", businessYear)
	rows, err := repository.database.QueryContext(ctx, fmt.Sprintf(`
		SELECT RecNo, NumSifra, IME, VRSTA
		FROM [%s].[dbo].[BankaZRVD]
		WHERE NumSifra IS NOT NULL
		ORDER BY NumSifra, RecNo`, databaseName))
	if err != nil {
		return nil, fmt.Errorf("list bank transaction types: %w", err)
	}
	defer rows.Close()
	types := make([]*BankTransactionType, 0)
	for rows.Next() {
		transactionType := &BankTransactionType{}
		if err := rows.Scan(&transactionType.ID, &transactionType.Code, &transactionType.Name, &transactionType.Direction); err != nil {
			return nil, fmt.Errorf("scan bank transaction type: %w", err)
		}
		types = append(types, transactionType)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("read bank transaction types: %w", err)
	}
	return types, nil
}

func (repository *BankStatementRepository) LatestNumber(ctx context.Context, businessYear string, bankAccount *string) (*int, error) {
	if !businessYearPattern.MatchString(businessYear) {
		return nil, fmt.Errorf("businessYear must contain only digits")
	}
	databaseName := fmt.Sprintf("BIRO%s1", businessYear)
	account := ""
	if bankAccount != nil {
		account = strings.TrimSpace(*bankAccount)
	}
	var latest sql.NullInt64
	if err := repository.database.QueryRowContext(ctx, fmt.Sprintf(`
		SELECT MAX(CAST(Stevilka AS int))
		FROM [%s].[dbo].[BankaZRSaldo]
		WHERE ISNULL(Deleted, 0) = 0 AND (@bankAccount = '' OR Racun = @bankAccount)`, databaseName),
		sql.Named("bankAccount", account)).Scan(&latest); err != nil {
		return nil, fmt.Errorf("get latest bank statement number: %w", err)
	}
	if !latest.Valid {
		return nil, nil
	}
	value := int(latest.Int64)
	return &value, nil
}

func (repository *BankStatementRepository) NumberByDate(ctx context.Context, businessYear string, statementDate time.Time, direction string) (*int, error) {
	if !businessYearPattern.MatchString(businessYear) {
		return nil, fmt.Errorf("businessYear must contain only digits")
	}
	comparison, ordering := "", ""
	switch direction {
	case "PREVIOUS":
		comparison, ordering = "<", "DESC"
	case "NEXT":
		comparison, ordering = ">", "ASC"
	case "EXACT":
		comparison, ordering = "=", "DESC"
	default:
		return nil, fmt.Errorf("direction must be PREVIOUS, NEXT, or EXACT")
	}
	databaseName := fmt.Sprintf("BIRO%s1", businessYear)
	var number int
	err := repository.database.QueryRowContext(ctx, fmt.Sprintf(`
		SELECT TOP 1 CAST(Stevilka AS int)
		FROM [%s].[dbo].[BankaZRSaldo]
		WHERE CAST(Datum AS date) %s CAST(@statementDate AS date)
		  AND ISNULL(Deleted, 0) = 0
		ORDER BY Datum %s, RecNo %s`, databaseName, comparison, ordering, ordering),
		sql.Named("statementDate", statementDate)).Scan(&number)
	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("get bank statement number by date: %w", err)
	}
	return &number, nil
}

func (repository *BankStatementRepository) ListMissingDates(ctx context.Context, businessYear string) ([]*MissingBankStatementDate, error) {
	if !businessYearPattern.MatchString(businessYear) {
		return nil, fmt.Errorf("businessYear must contain only digits")
	}

	var calendarYear int
	err := repository.database.QueryRowContext(ctx, `
		SELECT LetoPoslovanja
		FROM [Birokrat].[dbo].[PoslovnaLeta]
		WHERE Oznaka = @businessYear`,
		sql.Named("businessYear", businessYear),
	).Scan(&calendarYear)
	if err == sql.ErrNoRows {
		return nil, fmt.Errorf("business year %s was not found", businessYear)
	}
	if err != nil {
		return nil, fmt.Errorf("get bank statement calendar year: %w", err)
	}

	databaseName := fmt.Sprintf("BIRO%s1", businessYear)
	rows, err := repository.database.QueryContext(ctx, fmt.Sprintf(`
		WITH DateBounds AS (
			SELECT
				DATEFROMPARTS(@calendarYear, 1, 1) AS YearStart,
				CASE
					WHEN DATEFROMPARTS(@calendarYear, 12, 31) < DATEADD(day, -1, CAST(GETDATE() AS date))
						THEN DATEFROMPARTS(@calendarYear, 12, 31)
					ELSE DATEADD(day, -1, CAST(GETDATE() AS date))
				END AS LastExpectedDate
		),
		CalendarDates AS (
			SELECT YearStart AS MissingDate, LastExpectedDate
			FROM DateBounds
			WHERE YearStart <= LastExpectedDate
			UNION ALL
			SELECT DATEADD(day, 1, MissingDate), LastExpectedDate
			FROM CalendarDates
			WHERE MissingDate < LastExpectedDate
		)
		SELECT
			MissingDate,
			CASE WHEN DATEDIFF(day, '19000101', MissingDate) %% 7 IN (5, 6)
				THEN 1 ELSE 0 END AS IsWeekend
		FROM CalendarDates
		WHERE NOT EXISTS (
			SELECT 1
			FROM [%s].[dbo].[BankaZRSaldo] statementRow
			WHERE CAST(statementRow.Datum AS date) = MissingDate
			  AND ISNULL(statementRow.Deleted, 0) = 0
		)
		ORDER BY MissingDate DESC
		OPTION (MAXRECURSION 366)`, databaseName),
		sql.Named("calendarYear", calendarYear),
	)
	if err != nil {
		return nil, fmt.Errorf("list missing bank statement dates: %w", err)
	}
	defer rows.Close()

	missingDates := make([]*MissingBankStatementDate, 0)
	for rows.Next() {
		missingDate := &MissingBankStatementDate{}
		if err := rows.Scan(&missingDate.Date, &missingDate.IsWeekend); err != nil {
			return nil, fmt.Errorf("scan missing bank statement date: %w", err)
		}
		missingDates = append(missingDates, missingDate)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("read missing bank statement dates: %w", err)
	}
	return missingDates, nil
}

func (repository *BankStatementRepository) GetByNumber(ctx context.Context, businessYear string, number int) (*BankStatement, error) {
	if !businessYearPattern.MatchString(businessYear) {
		return nil, fmt.Errorf("businessYear must contain only digits")
	}
	if number < 1 {
		return nil, fmt.Errorf("statementNumber must be positive")
	}
	databaseName := fmt.Sprintf("BIRO%s1", businessYear)
	businessYearID, err := strconv.Atoi(businessYear)
	if err != nil {
		return nil, fmt.Errorf("invalid business year ID: %w", err)
	}
	statement := &BankStatement{}
	err = repository.database.QueryRowContext(ctx, fmt.Sprintf(`
		SELECT RecNo, Stevilka, Datum, Racun
		FROM [%s].[dbo].[BankaZRSaldo]
		WHERE Stevilka = @number AND ISNULL(Deleted, 0) = 0`, databaseName), sql.Named("number", number)).Scan(
		&statement.ID, &statement.StatementNumber, &statement.StatementDate, &statement.BankAccount)
	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("get bank statement: %w", err)
	}

	rows, err := repository.database.QueryContext(ctx, fmt.Sprintf(`
		SELECT transactionRow.RecNo, transactionRow.Datum, transactionRow.SifraPartnerja,
			transactionRow.ImePartnerja, transactionType.IME, transactionRow.VrstaDogodka,
			transactionRow.VBreme, transactionRow.VDobro, transactionRow.Stevilka,
			transactionRow.Sklic, transactionDetails.end_to_end_id, transactionRow.Opomba
		FROM [%s].[dbo].[BankaZR] transactionRow
		LEFT JOIN [%s].[dbo].[BankaZRVD] transactionType
		  ON transactionType.NumSifra = transactionRow.VrstaDogodka
		LEFT JOIN [Bureaucracy].[dbo].[bank_statement_transaction_details] transactionDetails
		  ON transactionDetails.business_year_id = @businessYearID
		 AND transactionDetails.bank_statement_transaction_id = transactionRow.RecNo
		WHERE transactionRow.Banka = @bankAccount
		  AND CAST(transactionRow.Datum AS date) = CAST(@statementDate AS date)
		ORDER BY transactionRow.RecNo`, databaseName, databaseName),
		sql.Named("businessYearID", businessYearID), sql.Named("bankAccount", statement.BankAccount), sql.Named("statementDate", statement.StatementDate))
	if err != nil {
		return nil, fmt.Errorf("get bank statement entries: %w", err)
	}
	defer rows.Close()
	statement.Entries = make([]*BankStatementEntry, 0)
	for rows.Next() {
		entry := &BankStatementEntry{StatementID: statement.ID, StatementNumber: statement.StatementNumber}
		if err := rows.Scan(&entry.ID, &entry.PaymentDate, &entry.CustomerID, &entry.CustomerName,
			&entry.TransactionType, &entry.TransactionTypeID, &entry.Outflow, &entry.Inflow,
			&entry.DocumentNumber, &entry.Reference, &entry.EndToEndID, &entry.Purpose); err != nil {
			return nil, fmt.Errorf("scan bank statement entry: %w", err)
		}
		statement.Entries = append(statement.Entries, entry)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("read bank statement entries: %w", err)
	}
	return statement, nil
}

func (repository *BankStatementRepository) Save(ctx context.Context, businessYear string, input model.BankStatementInput) (*BankStatement, error) {
	if !businessYearPattern.MatchString(businessYear) {
		return nil, fmt.Errorf("businessYear must contain only digits")
	}
	input.BankAccount = strings.TrimSpace(input.BankAccount)
	if input.StatementNumber < 0 || input.StatementNumber > 32767 {
		return nil, fmt.Errorf("statementNumber must be between 0 and 32767")
	}
	if input.BankAccount == "" {
		return nil, fmt.Errorf("bankAccount is required")
	}
	businessYearID, err := strconv.Atoi(businessYear)
	if err != nil {
		return nil, fmt.Errorf("invalid business year ID: %w", err)
	}
	if isIBAN(input.BankAccount) {
		account, accountErr := repository.EnsureAccount(ctx, businessYear, input.BankAccount)
		if accountErr != nil {
			return nil, accountErr
		}
		input.BankAccount = account.Code
	}
	for index, entry := range input.Entries {
		if entry == nil {
			return nil, fmt.Errorf("entry %d is required", index+1)
		}
		if entry.Reference != nil {
			reference := normalizeBankStatementReference(*entry.Reference)
			if utf8.RuneCountInString(reference) > maxBankStatementReferenceLength {
				return nil, fmt.Errorf("entry %d reference must be at most %d characters after removing spaces and hyphens", index+1, maxBankStatementReferenceLength)
			}
			if reference == "" {
				entry.Reference = nil
			} else {
				entry.Reference = &reference
			}
		}
		if entry.EndToEndID != nil {
			endToEndId := strings.TrimSpace(*entry.EndToEndID)
			if utf8.RuneCountInString(endToEndId) > maxBankStatementEndToEndIDLength {
				return nil, fmt.Errorf("entry %d end-to-end ID must be at most %d characters", index+1, maxBankStatementEndToEndIDLength)
			}
			if endToEndId == "" {
				entry.EndToEndID = nil
			} else {
				entry.EndToEndID = &endToEndId
			}
		}
		outflow, inflow := 0.0, 0.0
		if entry.Outflow != nil {
			outflow = *entry.Outflow
		}
		if entry.Inflow != nil {
			inflow = *entry.Inflow
		}
		if outflow < 0 || inflow < 0 || (outflow > 0 && inflow > 0) {
			return nil, fmt.Errorf("entry %d must have a non-negative outflow or inflow, not both", index+1)
		}
	}

	databaseName := fmt.Sprintf("BIRO%s1", businessYear)
	tx, err := repository.database.BeginTx(ctx, nil)
	if err != nil {
		return nil, fmt.Errorf("begin saving bank statement: %w", err)
	}
	defer func() { _ = tx.Rollback() }()
	if _, err = tx.ExecContext(ctx, "SET XACT_ABORT ON"); err != nil {
		return nil, err
	}

	statementID := 0
	if input.ID != nil && *input.ID > 0 {
		statementID = *input.ID
	}
	var duplicateDate bool
	if err = tx.QueryRowContext(ctx, fmt.Sprintf(`
		SELECT CASE WHEN EXISTS (
			SELECT 1
			FROM [%s].[dbo].[BankaZRSaldo] WITH (UPDLOCK, HOLDLOCK)
			WHERE CAST(Datum AS date) = CAST(@date AS date)
			  AND ISNULL(Deleted, 0) = 0
			  AND (@id = 0 OR RecNo <> @id)
		) THEN 1 ELSE 0 END`, databaseName),
		sql.Named("date", input.StatementDate), sql.Named("id", statementID)).Scan(&duplicateDate); err != nil {
		return nil, fmt.Errorf("check bank statement date: %w", err)
	}
	if duplicateDate {
		return nil, fmt.Errorf("a bank statement for %s already exists", input.StatementDate.Format(time.DateOnly))
	}

	var oldDate *time.Time
	var oldAccount *string
	oldInvoiceNumbers := make([]string, 0)
	if statementID > 0 {
		if err = tx.QueryRowContext(ctx, fmt.Sprintf(`SELECT Datum, Racun FROM [%s].[dbo].[BankaZRSaldo] WHERE RecNo=@id`, databaseName), sql.Named("id", statementID)).Scan(&oldDate, &oldAccount); err != nil {
			return nil, fmt.Errorf("find bank statement for update: %w", err)
		}
		if oldDate != nil && oldAccount != nil {
			oldInvoiceNumbers, err = paidInvoiceNumbers(ctx, tx, databaseName, *oldDate, *oldAccount)
			if err != nil {
				return nil, err
			}
		}
		_, err = tx.ExecContext(ctx, fmt.Sprintf(`UPDATE [%s].[dbo].[BankaZRSaldo]
			SET Stevilka=@number, Datum=@date, Racun=@account, SaldoBreme=@outflow, SaldoDobro=@inflow, Deleted=0 WHERE RecNo=@id`, databaseName),
			sql.Named("id", statementID), sql.Named("number", input.StatementNumber), sql.Named("date", input.StatementDate), sql.Named("account", input.BankAccount),
			sql.Named("outflow", sumEntryAmounts(input.Entries, true)), sql.Named("inflow", sumEntryAmounts(input.Entries, false)))
	} else {
		var duplicateNumber bool
		if err = tx.QueryRowContext(ctx, fmt.Sprintf(`
			SELECT CASE WHEN EXISTS (
				SELECT 1
				FROM [%s].[dbo].[BankaZRSaldo] WITH (UPDLOCK, HOLDLOCK)
				WHERE Stevilka = @number AND ISNULL(Deleted, 0) = 0
			) THEN 1 ELSE 0 END`, databaseName),
			sql.Named("number", input.StatementNumber)).Scan(&duplicateNumber); err != nil {
			return nil, fmt.Errorf("check bank statement number: %w", err)
		}
		if duplicateNumber {
			return nil, fmt.Errorf("a bank statement with number %d already exists", input.StatementNumber)
		}
		statementID, err = insertBankStatementHeader(ctx, tx, databaseName, input)
	}
	if err != nil {
		return nil, fmt.Errorf("save bank statement header: %w", err)
	}

	if _, err = tx.ExecContext(ctx, "CREATE TABLE #SavedBankEntries (RecNo int NOT NULL PRIMARY KEY)"); err != nil {
		return nil, err
	}
	for _, entry := range input.Entries {
		entryID := 0
		args := bankStatementEntryArgs(input.StatementDate, input.BankAccount, entry)
		if entry.ID != nil && *entry.ID > 0 {
			entryID = *entry.ID
			args = append(args, sql.Named("id", entryID))
			result, updateErr := tx.ExecContext(ctx, fmt.Sprintf(`UPDATE [%s].[dbo].[BankaZR]
				SET Datum=@date, Banka=@account, SifraPartnerja=@customerID, ImePartnerja=@customerName,
					VrstaDogodka=@eventType, VBreme=@outflow, VDobro=@inflow, Stevilka=@documentNumber,
					Sklic=@reference, Opomba=@purpose
				WHERE RecNo=@id`, databaseName), args...)
			if updateErr != nil {
				return nil, fmt.Errorf("update bank statement entry: %w", updateErr)
			}
			if affected, _ := result.RowsAffected(); affected != 1 {
				return nil, fmt.Errorf("bank statement entry %d was not found", entryID)
			}
		} else {
			entryID, err = insertBankStatementEntry(ctx, tx, databaseName, args)
			if err != nil {
				return nil, err
			}
		}
		if _, err = tx.ExecContext(ctx, "INSERT INTO #SavedBankEntries (RecNo) VALUES (@id)", sql.Named("id", entryID)); err != nil {
			return nil, err
		}
		if entry.EndToEndID == nil {
			if _, err = tx.ExecContext(ctx, `DELETE FROM [Bureaucracy].[dbo].[bank_statement_transaction_details]
				WHERE business_year_id=@businessYearID AND bank_statement_transaction_id=@entryID`,
				sql.Named("businessYearID", businessYearID), sql.Named("entryID", entryID)); err != nil {
				return nil, fmt.Errorf("remove bank statement entry end-to-end ID: %w", err)
			}
		} else {
			if err = saveBankStatementEntryEndToEndID(ctx, tx, businessYearID, entryID, *entry.EndToEndID); err != nil {
				return nil, err
			}
		}
	}
	_, err = tx.ExecContext(ctx, fmt.Sprintf(`UPDATE existingEntry
		SET existingEntry.Stevilka=NULL
		FROM [%s].[dbo].[BankaZR] existingEntry
		WHERE NULLIF(LTRIM(RTRIM(existingEntry.Stevilka)), '') IS NOT NULL
		  AND NOT EXISTS (
			SELECT 1 FROM #SavedBankEntries saved
			WHERE saved.RecNo=existingEntry.RecNo
		  )
		  AND EXISTS (
			SELECT 1
			FROM #SavedBankEntries saved
			INNER JOIN [%s].[dbo].[BankaZR] savedEntry ON savedEntry.RecNo=saved.RecNo
			WHERE NULLIF(LTRIM(RTRIM(savedEntry.Stevilka)), '') IS NOT NULL
			  AND UPPER(LTRIM(RTRIM(savedEntry.Stevilka)))=UPPER(LTRIM(RTRIM(existingEntry.Stevilka)))
		  )
		  AND NOT (
			EXISTS (
				SELECT 1
				FROM [%s].[dbo].[BankaZRVD] existingType
				WHERE existingType.NumSifra=existingEntry.VrstaDogodka
				  AND existingType.IME=@partialPaymentType
			)
			AND EXISTS (
				SELECT 1
				FROM #SavedBankEntries saved
				INNER JOIN [%s].[dbo].[BankaZR] savedEntry ON savedEntry.RecNo=saved.RecNo
				INNER JOIN [%s].[dbo].[BankaZRVD] savedType ON savedType.NumSifra=savedEntry.VrstaDogodka
				WHERE savedType.IME=@partialPaymentType
				  AND NULLIF(LTRIM(RTRIM(savedEntry.Stevilka)), '') IS NOT NULL
				  AND UPPER(LTRIM(RTRIM(savedEntry.Stevilka)))=UPPER(LTRIM(RTRIM(existingEntry.Stevilka)))
			)
		  )`, databaseName, databaseName, databaseName, databaseName, databaseName),
		sql.Named("partialPaymentType", partialCustomerInvoicePaymentType))
	if err != nil {
		return nil, fmt.Errorf("clear document numbers moved to saved bank statement: %w", err)
	}
	if oldDate != nil && oldAccount != nil {
		_, err = tx.ExecContext(ctx, fmt.Sprintf(`DELETE transactionDetails
			FROM [Bureaucracy].[dbo].[bank_statement_transaction_details] transactionDetails
			INNER JOIN [%s].[dbo].[BankaZR] transactionRow
			  ON transactionRow.RecNo=transactionDetails.bank_statement_transaction_id
			WHERE transactionDetails.business_year_id=@businessYearID
			  AND transactionRow.Banka=@oldAccount
			  AND CAST(transactionRow.Datum AS date)=CAST(@oldDate AS date)
			  AND NOT EXISTS (SELECT 1 FROM #SavedBankEntries saved WHERE saved.RecNo=transactionRow.RecNo)`, databaseName),
			sql.Named("businessYearID", businessYearID), sql.Named("oldAccount", oldAccount), sql.Named("oldDate", oldDate))
		if err != nil {
			return nil, fmt.Errorf("remove stale bank statement entry references: %w", err)
		}
		_, err = tx.ExecContext(ctx, fmt.Sprintf(`DELETE transactionRow FROM [%s].[dbo].[BankaZR] transactionRow
			WHERE transactionRow.Banka=@oldAccount AND CAST(transactionRow.Datum AS date)=CAST(@oldDate AS date)
			AND NOT EXISTS (SELECT 1 FROM #SavedBankEntries saved WHERE saved.RecNo=transactionRow.RecNo)`, databaseName),
			sql.Named("oldAccount", oldAccount), sql.Named("oldDate", oldDate))
		if err != nil {
			return nil, fmt.Errorf("remove stale bank statement entries: %w", err)
		}
	}
	if err = clearPaidInvoices(ctx, tx, businessYear, oldInvoiceNumbers); err != nil {
		return nil, err
	}
	if err = updatePaidInvoices(ctx, tx, businessYear, input.StatementDate, input.Entries, oldInvoiceNumbers); err != nil {
		return nil, err
	}
	if err = tx.Commit(); err != nil {
		return nil, fmt.Errorf("commit bank statement: %w", err)
	}
	return repository.GetByNumber(ctx, businessYear, input.StatementNumber)
}

func (repository *BankStatementRepository) Import(ctx context.Context, businessYear string, statementDate time.Time, iban string, entries []*model.BankStatementEntryInput) (*BankStatement, bool, error) {
	if !businessYearPattern.MatchString(businessYear) {
		return nil, false, fmt.Errorf("businessYear must contain only digits")
	}
	businessYearID, err := strconv.Atoi(businessYear)
	if err != nil {
		return nil, false, fmt.Errorf("invalid business year ID: %w", err)
	}
	databaseName := fmt.Sprintf("BIRO%s1", businessYear)
	tx, err := repository.database.BeginTx(ctx, nil)
	if err != nil {
		return nil, false, fmt.Errorf("begin importing bank statement: %w", err)
	}
	defer func() { _ = tx.Rollback() }()
	if _, err = tx.ExecContext(ctx, "SET XACT_ABORT ON"); err != nil {
		return nil, false, err
	}

	account, err := ensureBankAccount(ctx, tx, businessYear, iban)
	if err != nil {
		return nil, false, err
	}
	if strings.TrimSpace(account.Code) == "" {
		return nil, false, fmt.Errorf("the bank account for this IBAN has no account code")
	}
	statement := &BankStatement{StatementDate: &statementDate}
	var matchesAccount bool
	err = tx.QueryRowContext(ctx, fmt.Sprintf(`
		SELECT TOP 1 RecNo, Stevilka, Racun,
			CAST(CASE WHEN Racun = @account THEN 1 ELSE 0 END AS bit) AS MatchesAccount
		FROM [%s].[dbo].[BankaZRSaldo] WITH (UPDLOCK, HOLDLOCK)
		WHERE CAST(Datum AS date) = CAST(@date AS date) AND ISNULL(Deleted, 0) = 0
		ORDER BY MatchesAccount DESC, RecNo DESC`, databaseName),
		sql.Named("date", statementDate), sql.Named("account", account.Code)).Scan(
		&statement.ID, &statement.StatementNumber, &statement.BankAccount, &matchesAccount)
	merged := err == nil
	if err != nil && err != sql.ErrNoRows {
		return nil, false, fmt.Errorf("find bank statement to import: %w", err)
	}
	if merged {
		if !matchesAccount {
			return nil, false, fmt.Errorf("the bank statement for %s belongs to a different account", statementDate.Format(time.DateOnly))
		}
		if len(entries) > 0 {
			_, err = tx.ExecContext(ctx, fmt.Sprintf(`UPDATE [%s].[dbo].[BankaZRSaldo]
				SET SaldoBreme = ISNULL(SaldoBreme, 0) + @outflow,
					SaldoDobro = ISNULL(SaldoDobro, 0) + @inflow
				WHERE RecNo = @id`, databaseName),
				sql.Named("id", statement.ID), sql.Named("outflow", sumEntryAmounts(entries, true)),
				sql.Named("inflow", sumEntryAmounts(entries, false)))
			if err != nil {
				return nil, false, fmt.Errorf("update merged bank statement totals: %w", err)
			}
		}
	} else {
		var number int
		err = tx.QueryRowContext(ctx, fmt.Sprintf(`
			SELECT ISNULL(MAX(CAST(Stevilka AS int)), 0) + 1
			FROM [%s].[dbo].[BankaZRSaldo] WITH (UPDLOCK, HOLDLOCK)
			WHERE ISNULL(Deleted, 0) = 0`, databaseName)).Scan(&number)
		if err != nil {
			return nil, false, fmt.Errorf("determine the next bank statement number: %w", err)
		}
		if number < 0 || number > 32767 {
			return nil, false, fmt.Errorf("statementNumber must be between 0 and 32767")
		}
		statement.ID, err = insertBankStatementHeader(ctx, tx, databaseName, model.BankStatementInput{
			StatementNumber: number, StatementDate: statementDate, BankAccount: account.Code, Entries: entries,
		})
		if err != nil {
			return nil, false, fmt.Errorf("save bank statement header: %w", err)
		}
		statement.StatementNumber = &number
		statement.BankAccount = &account.Code
	}

	for _, entry := range entries {
		entryID, err := insertBankStatementEntry(ctx, tx, databaseName, bankStatementEntryArgs(statementDate, *statement.BankAccount, entry))
		if err != nil {
			return nil, false, err
		}
		if entry.EndToEndID != nil {
			if err := saveBankStatementEntryEndToEndID(ctx, tx, businessYearID, entryID, *entry.EndToEndID); err != nil {
				return nil, false, err
			}
		}
	}
	if err := tx.Commit(); err != nil {
		return nil, false, fmt.Errorf("commit bank statement import: %w", err)
	}
	return statement, merged, nil
}

func insertBankStatementHeader(ctx context.Context, tx *sql.Tx, databaseName string, input model.BankStatementInput) (int, error) {
	var statementID int
	err := tx.QueryRowContext(ctx, fmt.Sprintf(`INSERT INTO [%s].[dbo].[BankaZRSaldo]
		(Stevilka, Datum, Racun, SaldoBreme, SaldoDobro, Deleted) OUTPUT INSERTED.RecNo
		VALUES (@number, @date, @account, @outflow, @inflow, 0)`, databaseName),
		sql.Named("number", input.StatementNumber), sql.Named("date", input.StatementDate), sql.Named("account", input.BankAccount),
		sql.Named("outflow", sumEntryAmounts(input.Entries, true)), sql.Named("inflow", sumEntryAmounts(input.Entries, false))).Scan(&statementID)
	return statementID, err
}

func bankStatementEntryArgs(statementDate time.Time, account string, entry *model.BankStatementEntryInput) []any {
	return []any{sql.Named("date", statementDate), sql.Named("account", account),
		sql.Named("customerID", entry.CustomerID), sql.Named("customerName", entry.CustomerName),
		sql.Named("eventType", entry.TransactionTypeID), sql.Named("outflow", entry.Outflow),
		sql.Named("inflow", entry.Inflow), sql.Named("documentNumber", entry.DocumentNumber),
		sql.Named("reference", entry.Reference), sql.Named("purpose", entry.Purpose)}
}

func insertBankStatementEntry(ctx context.Context, tx *sql.Tx, databaseName string, args []any) (int, error) {
	var entryID int
	err := tx.QueryRowContext(ctx, fmt.Sprintf(`INSERT INTO [%s].[dbo].[BankaZR]
		(Datum, Banka, SifraPartnerja, ImePartnerja, VrstaDogodka, VBreme, VDobro, Stevilka, Sklic, Opomba, JeZR, SIT, TKDIS)
		OUTPUT INSERTED.RecNo VALUES (@date, @account, @customerID, @customerName, @eventType, @outflow, @inflow, @documentNumber, @reference, @purpose, -1, -1, 0)`,
		databaseName), args...).Scan(&entryID)
	if err != nil {
		return 0, fmt.Errorf("insert bank statement entry: %w", err)
	}
	return entryID, nil
}

func saveBankStatementEntryEndToEndID(ctx context.Context, tx *sql.Tx, businessYearID, entryID int, endToEndID string) error {
	_, err := tx.ExecContext(ctx, `MERGE [Bureaucracy].[dbo].[bank_statement_transaction_details] AS target
		USING (SELECT @businessYearID AS business_year_id, @entryID AS bank_statement_transaction_id) AS source
		ON target.business_year_id=source.business_year_id
		AND target.bank_statement_transaction_id=source.bank_statement_transaction_id
		WHEN MATCHED THEN UPDATE SET end_to_end_id=@endToEndId, updated_at=SYSUTCDATETIME()
		WHEN NOT MATCHED THEN INSERT (business_year_id,bank_statement_transaction_id,end_to_end_id)
		VALUES (@businessYearID,@entryID,@endToEndId);`,
		sql.Named("businessYearID", businessYearID), sql.Named("entryID", entryID), sql.Named("endToEndId", endToEndID))
	if err != nil {
		return fmt.Errorf("save bank statement entry end-to-end ID: %w", err)
	}
	return nil
}

func paidInvoiceNumbers(ctx context.Context, tx *sql.Tx, databaseName string, statementDate time.Time, bankAccount string) ([]string, error) {
	rows, err := tx.QueryContext(ctx, fmt.Sprintf(`SELECT DISTINCT LTRIM(RTRIM(Stevilka))
		FROM [%s].[dbo].[BankaZR]
		WHERE Banka=@bankAccount AND CAST(Datum AS date)=CAST(@statementDate AS date)
			AND VDobro > 0 AND NULLIF(LTRIM(RTRIM(Stevilka)), '') IS NOT NULL`, databaseName),
		sql.Named("bankAccount", bankAccount), sql.Named("statementDate", statementDate))
	if err != nil {
		return nil, fmt.Errorf("find invoices paid by bank statement: %w", err)
	}
	defer rows.Close()

	invoiceNumbers := make([]string, 0)
	for rows.Next() {
		var invoiceNumber string
		if err := rows.Scan(&invoiceNumber); err != nil {
			return nil, fmt.Errorf("scan invoice paid by bank statement: %w", err)
		}
		invoiceNumbers = append(invoiceNumbers, invoiceNumber)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("read invoices paid by bank statement: %w", err)
	}
	return invoiceNumbers, nil
}

func sumEntryAmounts(entries []*model.BankStatementEntryInput, outflow bool) float64 {
	total := 0.0
	for _, entry := range entries {
		if entry == nil {
			continue
		}
		value := entry.Inflow
		if outflow {
			value = entry.Outflow
		}
		if value != nil {
			total += *value
		}
	}
	return total
}

func NewBankStatementRepository(database *sql.DB) *BankStatementRepository {
	return &BankStatementRepository{database: database}
}

func normalizeBankAccountNumber(value string) string {
	return strings.ToUpper(strings.ReplaceAll(strings.ReplaceAll(strings.TrimSpace(value), " ", ""), "-", ""))
}

func isIBAN(value string) bool {
	value = normalizeBankAccountNumber(value)
	if len(value) < 15 || len(value) > 34 {
		return false
	}
	return value[0] >= 'A' && value[0] <= 'Z' && value[1] >= 'A' && value[1] <= 'Z' &&
		value[2] >= '0' && value[2] <= '9' && value[3] >= '0' && value[3] <= '9'
}

func (repository *BankStatementRepository) EnsureAccount(ctx context.Context, businessYear string, accountNumber string) (*BankAccount, error) {
	if !businessYearPattern.MatchString(businessYear) {
		return nil, fmt.Errorf("businessYear must contain only digits")
	}
	tx, err := repository.database.BeginTx(ctx, nil)
	if err != nil {
		return nil, fmt.Errorf("begin ensuring bank account: %w", err)
	}
	defer func() { _ = tx.Rollback() }()
	account, err := ensureBankAccount(ctx, tx, businessYear, accountNumber)
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(); err != nil {
		return nil, fmt.Errorf("commit bank account: %w", err)
	}
	return account, nil
}

func ensureBankAccount(ctx context.Context, tx *sql.Tx, businessYear string, accountNumber string) (*BankAccount, error) {
	accountNumber = normalizeBankAccountNumber(accountNumber)
	if accountNumber == "" || len(accountNumber) > 34 {
		return nil, fmt.Errorf("accountNumber must contain between 1 and 34 characters")
	}
	for _, character := range accountNumber {
		if (character < 'A' || character > 'Z') && (character < '0' || character > '9') {
			return nil, fmt.Errorf("accountNumber must contain only letters and digits")
		}
	}

	databaseName := fmt.Sprintf("BIRO%s3", businessYear)
	account := &BankAccount{}
	findQuery := fmt.Sprintf(`
		SELECT TOP 1 RecNo, COALESCE(Sifra, ''), Opis, COALESCE(StevilkaRacuna, ZR)
		FROM [%s].[dbo].[TolarskiRacuni] WITH (UPDLOCK, HOLDLOCK)
		WHERE UPPER(REPLACE(REPLACE(COALESCE(StevilkaRacuna, ''), ' ', ''), '-', '')) = @accountNumber
		   OR UPPER(REPLACE(REPLACE(COALESCE(ZR, ''), ' ', ''), '-', '')) = @accountNumber
		ORDER BY RecNo`, databaseName)
	err := tx.QueryRowContext(ctx, findQuery, sql.Named("accountNumber", accountNumber)).Scan(
		&account.ID, &account.Code, &account.Name, &account.AccountNumber)
	if err == nil {
		return account, nil
	}
	if err != sql.ErrNoRows {
		return nil, fmt.Errorf("find bank account: %w", err)
	}

	var latestCode sql.NullInt64
	if err = tx.QueryRowContext(ctx, fmt.Sprintf(`
		SELECT MAX(TRY_CONVERT(int, Sifra))
		FROM [%s].[dbo].[TolarskiRacuni] WITH (UPDLOCK, HOLDLOCK)`, databaseName)).Scan(&latestCode); err != nil {
		return nil, fmt.Errorf("find latest bank account code: %w", err)
	}
	nextCode := 0
	if latestCode.Valid {
		nextCode = int(latestCode.Int64) + 1
	}
	account.Code = fmt.Sprintf("%03d", nextCode)
	accountSuffix := accountNumber
	if len(accountSuffix) > 4 {
		accountSuffix = accountSuffix[len(accountSuffix)-4:]
	}
	name := fmt.Sprintf("Bank account %s", accountSuffix)
	err = tx.QueryRowContext(ctx, fmt.Sprintf(`
		INSERT INTO [%s].[dbo].[TolarskiRacuni]
			(Sifra, Opis, StevilkaRacuna, ZR, OtvoritvenoStanje, VrstaRacuna)
		OUTPUT INSERTED.RecNo
		VALUES (@code, @name, CASE WHEN LEN(@accountNumber) <= 25 THEN @accountNumber END, @accountNumber, 0, 2)`, databaseName),
		sql.Named("code", account.Code), sql.Named("name", name), sql.Named("accountNumber", accountNumber)).Scan(&account.ID)
	if err != nil {
		return nil, fmt.Errorf("create bank account: %w", err)
	}
	account.Name = &name
	account.AccountNumber = &accountNumber
	return account, nil
}

func (repository *BankStatementRepository) ListAccounts(ctx context.Context, businessYear string) ([]*BankAccount, error) {
	if !businessYearPattern.MatchString(businessYear) {
		return nil, fmt.Errorf("businessYear must contain only digits")
	}

	databaseName := fmt.Sprintf("BIRO%s3", businessYear)
	rows, err := repository.database.QueryContext(ctx, fmt.Sprintf(`
		SELECT RecNo, COALESCE(Sifra, ''), Opis, COALESCE(StevilkaRacuna, ZR)
		FROM [%s].[dbo].[TolarskiRacuni]
		WHERE NULLIF(LTRIM(RTRIM(Sifra)), '') IS NOT NULL
		ORDER BY Sifra, RecNo`, databaseName))
	if err != nil {
		return nil, fmt.Errorf("list bank accounts: %w", err)
	}
	defer rows.Close()

	accounts := make([]*BankAccount, 0)
	for rows.Next() {
		account := &BankAccount{}
		if err := rows.Scan(&account.ID, &account.Code, &account.Name, &account.AccountNumber); err != nil {
			return nil, fmt.Errorf("scan bank account: %w", err)
		}
		accounts = append(accounts, account)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("read bank accounts: %w", err)
	}
	return accounts, nil
}

func (repository *BankStatementRepository) Search(
	ctx context.Context,
	businessYear string,
	dateFrom *time.Time,
	dateTo *time.Time,
	statementNumber *int,
	documentNumber *string,
	reference *string,
	bankAccount *string,
	customerID *string,
	customerName *string,
	sortBy *string,
	sortDirection *string,
	page int,
	pageSize int,
) (*BankStatementPage, error) {
	if !businessYearPattern.MatchString(businessYear) {
		return nil, fmt.Errorf("businessYear must contain only digits")
	}
	if page < 1 {
		return nil, fmt.Errorf("page must be at least 1")
	}
	if pageSize < 1 || pageSize > 10000 {
		return nil, fmt.Errorf("pageSize must be between 1 and 10000")
	}
	if dateFrom != nil && dateTo != nil && dateFrom.After(*dateTo) {
		return nil, fmt.Errorf("dateFrom must not be after dateTo")
	}
	if statementNumber != nil && *statementNumber < 0 {
		return nil, fmt.Errorf("statementNumber must not be negative")
	}
	orderBy, err := bankStatementOrderBy(sortBy, sortDirection)
	if err != nil {
		return nil, err
	}

	databaseName := fmt.Sprintf("BIRO%s1", businessYear)
	businessYearID, err := strconv.Atoi(businessYear)
	if err != nil {
		return nil, fmt.Errorf("invalid business year ID: %w", err)
	}
	bankAccountValue := ""
	if bankAccount != nil {
		bankAccountValue = strings.TrimSpace(*bankAccount)
	}
	arguments := []any{
		sql.Named("businessYearID", businessYearID),
		sql.Named("dateFrom", nullableTime(dateFrom)),
		sql.Named("dateTo", nullableTime(dateTo)),
		sql.Named("statementNumber", statementNumber),
		sql.Named("documentNumber", lib.OptionalLikePattern(documentNumber)),
		sql.Named("reference", lib.OptionalLikePattern(reference)),
		sql.Named("bankAccount", bankAccountValue),
		sql.Named("customerID", lib.OptionalLikePattern(customerID)),
		sql.Named("customerName", lib.OptionalLikePattern(customerName)),
	}
	transactionFilter := `
		(@dateFrom IS NULL OR transactionRow.Datum >= @dateFrom)
		AND (@dateTo IS NULL OR transactionRow.Datum < DATEADD(day, 1, @dateTo))`
	statementMatchFilter := transactionFilter + `
		AND (@documentNumber = '' OR transactionRow.Stevilka LIKE @documentNumber ESCAPE '\')
		AND (@reference = '' OR transactionRow.Sklic LIKE @reference ESCAPE '\'
			OR transactionDetails.end_to_end_id LIKE @reference ESCAPE '\'
			OR transactionRow.Opomba LIKE @reference ESCAPE '\')
		AND (@customerID = '' OR transactionRow.SifraPartnerja LIKE @customerID ESCAPE '\')
		AND (@customerName = '' OR transactionRow.ImePartnerja LIKE @customerName ESCAPE '\')`

	var totalCount int
	err = repository.database.QueryRowContext(ctx, fmt.Sprintf(`
		SELECT COUNT(*)
		FROM [%s].[dbo].[BankaZRSaldo] statementRow
		WHERE ISNULL(statementRow.Deleted, 0) = 0
		  AND (@statementNumber IS NULL OR statementRow.Stevilka = @statementNumber)
		  AND (@bankAccount = '' OR statementRow.Racun = @bankAccount)
		  AND EXISTS (
			SELECT 1
			FROM [%s].[dbo].[BankaZR] transactionRow
			LEFT JOIN [Bureaucracy].[dbo].[bank_statement_transaction_details] transactionDetails
			  ON transactionDetails.business_year_id = @businessYearID
			 AND transactionDetails.bank_statement_transaction_id = transactionRow.RecNo
			WHERE transactionRow.Banka = statementRow.Racun
			  AND CAST(transactionRow.Datum AS date) = CAST(statementRow.Datum AS date)
			  AND %s
		  )`, databaseName, databaseName, statementMatchFilter), arguments...).Scan(&totalCount)
	if err != nil {
		return nil, fmt.Errorf("count bank statements: %w", err)
	}

	queryArguments := append(arguments,
		sql.Named("offset", (page-1)*pageSize),
		sql.Named("pageSize", pageSize),
	)
	rows, err := repository.database.QueryContext(ctx, fmt.Sprintf(`
		WITH PagedStatements AS (
			SELECT statementRow.RecNo, statementRow.Stevilka, statementRow.Datum, statementRow.Racun
			FROM [%s].[dbo].[BankaZRSaldo] statementRow
			WHERE ISNULL(statementRow.Deleted, 0) = 0
			  AND (@statementNumber IS NULL OR statementRow.Stevilka = @statementNumber)
			  AND (@bankAccount = '' OR statementRow.Racun = @bankAccount)
			  AND EXISTS (
				SELECT 1
				FROM [%s].[dbo].[BankaZR] transactionRow
				LEFT JOIN [Bureaucracy].[dbo].[bank_statement_transaction_details] transactionDetails
				  ON transactionDetails.business_year_id = @businessYearID
				 AND transactionDetails.bank_statement_transaction_id = transactionRow.RecNo
				WHERE transactionRow.Banka = statementRow.Racun
				  AND CAST(transactionRow.Datum AS date) = CAST(statementRow.Datum AS date)
				  AND %s
			  )
			ORDER BY %s
			OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY
		)
		SELECT
			transactionRow.RecNo,
			statementRow.RecNo,
			statementRow.Stevilka,
			transactionRow.Datum,
			transactionRow.SifraPartnerja,
			transactionRow.ImePartnerja,
			transactionType.IME,
			transactionRow.VrstaDogodka,
			transactionRow.VBreme,
			transactionRow.VDobro,
			transactionRow.Stevilka,
			transactionRow.Sklic,
			transactionDetails.end_to_end_id,
			transactionRow.Opomba
		FROM PagedStatements statementRow
		JOIN [%s].[dbo].[BankaZR] transactionRow
		  ON transactionRow.Banka = statementRow.Racun
		 AND CAST(transactionRow.Datum AS date) = CAST(statementRow.Datum AS date)
		LEFT JOIN [%s].[dbo].[BankaZRVD] transactionType
		  ON transactionType.NumSifra = transactionRow.VrstaDogodka
		LEFT JOIN [Bureaucracy].[dbo].[bank_statement_transaction_details] transactionDetails
		  ON transactionDetails.business_year_id = @businessYearID
		 AND transactionDetails.bank_statement_transaction_id = transactionRow.RecNo
		WHERE %s
		ORDER BY %s, transactionRow.RecNo`, databaseName, databaseName,
		statementMatchFilter, orderBy, databaseName, databaseName, transactionFilter, orderBy), queryArguments...)
	if err != nil {
		return nil, fmt.Errorf("search bank statements: %w", err)
	}
	defer rows.Close()

	entries := make([]*BankStatementEntry, 0)
	for rows.Next() {
		entry := &BankStatementEntry{}
		if err := rows.Scan(
			&entry.ID,
			&entry.StatementID,
			&entry.StatementNumber,
			&entry.PaymentDate,
			&entry.CustomerID,
			&entry.CustomerName,
			&entry.TransactionType,
			&entry.TransactionTypeID,
			&entry.Outflow,
			&entry.Inflow,
			&entry.DocumentNumber,
			&entry.Reference,
			&entry.EndToEndID,
			&entry.Purpose,
		); err != nil {
			return nil, fmt.Errorf("scan bank statement entry: %w", err)
		}
		entries = append(entries, entry)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("read bank statements: %w", err)
	}

	totalPages := 0
	if totalCount > 0 {
		totalPages = (totalCount + pageSize - 1) / pageSize
	}
	return &BankStatementPage{
		Entries: entries, TotalCount: totalCount, Page: page,
		PageSize: pageSize, TotalPages: totalPages,
	}, nil
}

func bankStatementOrderBy(sortBy *string, sortDirection *string) (string, error) {
	if sortBy == nil && sortDirection == nil {
		return "statementRow.Datum DESC, statementRow.Stevilka DESC, statementRow.RecNo DESC", nil
	}
	if sortBy == nil || sortDirection == nil {
		return "", fmt.Errorf("sortBy and sortDirection must be provided together")
	}
	if *sortBy != "date" {
		return "", fmt.Errorf("invalid bank statement sort column %q", *sortBy)
	}
	direction := strings.ToUpper(*sortDirection)
	if direction != "ASC" && direction != "DESC" {
		return "", fmt.Errorf("sortDirection must be asc or desc")
	}
	return "statementRow.Datum " + direction + ", statementRow.Stevilka " + direction +
		", statementRow.RecNo " + direction, nil
}
