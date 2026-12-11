package main

import (
	"context"
	"database/sql"
	"database/sql/driver"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"time"
	"unicode/utf16"

	"github.com/google/uuid"
)

type businessYearDatabaseCopy struct {
	source, destination, staging  string
	dataName, logName             string
	dataPath, logPath, backupPath string
	stagingID                     int
}

func (repository *BusinessYearRepository) Create(ctx context.Context, code, description string, year int, derivedFrom string) (_ *BusinessYear, createErr error) {
	code, description, derivedFrom = strings.TrimSpace(code), strings.TrimSpace(description), strings.TrimSpace(derivedFrom)
	if len(code) != 2 || !businessYearPattern.MatchString(code) ||
		len(derivedFrom) != 2 || !businessYearPattern.MatchString(derivedFrom) {
		return nil, fmt.Errorf("business year and source codes must each contain exactly two digits")
	}
	if code == derivedFrom {
		return nil, fmt.Errorf("business year code must differ from its source")
	}
	if description == "" || len(utf16.Encode([]rune(description))) > 50 {
		return nil, fmt.Errorf("business year description must contain between 1 and 50 characters")
	}
	if year < 1 || year > 9999 {
		return nil, fmt.Errorf("calendar year must be between 1 and 9999")
	}

	conn, err := repository.database.Conn(ctx)
	if err != nil {
		return nil, fmt.Errorf("connect for business year creation: %w", err)
	}
	defer conn.Close()
	defer conn.Raw(func(any) error { return driver.ErrBadConn })

	var lockResult int
	err = conn.QueryRowContext(ctx, `
		USE [master];
		DECLARE @result int;
		EXEC @result = sys.sp_getapplock @Resource = N'Bureaucracy.BusinessYear.Create',
			@LockMode = N'Exclusive', @LockOwner = N'Session', @LockTimeout = 0;
		SELECT @result;`).Scan(&lockResult)
	if err != nil {
		return nil, fmt.Errorf("lock business year creation: %w", err)
	}
	if lockResult < 0 {
		return nil, fmt.Errorf("business year creation is already in progress")
	}
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 30*time.Minute)
	defer cancel()

	var matchingSourceRows int
	var destinationExists bool
	err = conn.QueryRowContext(ctx, `
		SELECT
			(SELECT COUNT(*) FROM [Birokrat].[dbo].[PoslovnaLeta] WHERE Oznaka = @source),
			CAST(CASE WHEN EXISTS (SELECT 1 FROM [Birokrat].[dbo].[PoslovnaLeta] WHERE Oznaka = @code)
				OR EXISTS (SELECT 1 FROM sys.databases WHERE name LIKE @destinationPattern)
				THEN 1 ELSE 0 END AS bit);`,
		sql.Named("source", derivedFrom), sql.Named("code", code), sql.Named("destinationPattern", "BIRO"+code+"[0-9]"),
	).Scan(&matchingSourceRows, &destinationExists)
	if err != nil {
		return nil, fmt.Errorf("check business year codes: %w", err)
	}
	if destinationExists {
		return nil, fmt.Errorf("business year %s or its databases already exist", code)
	}
	if matchingSourceRows != 1 {
		return nil, fmt.Errorf("source business year %s must have exactly one registration", derivedFrom)
	}

	if strings.ContainsAny(repository.tempFolder, "*?") {
		return nil, fmt.Errorf("business year temporary folder must not contain wildcard characters")
	}
	copies, err := repository.businessYearDatabaseCopies(ctx, conn, code, derivedFrom)
	if err != nil {
		return nil, err
	}
	backupsAttempted := 0
	defer func() {
		cleanupCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), time.Minute)
		defer cancel()
		for _, copy := range copies[:backupsAttempted] {
			if err := copy.removeBackup(cleanupCtx, repository.database); err != nil {
				slog.Error("business year backup cleanup failed", "error", err)
			}
		}
	}()
	for index, copy := range copies {
		backupsAttempted = index + 1
		if err := copy.backUp(ctx, conn); err != nil {
			return nil, err
		}
	}

	defer func() {
		if createErr == nil {
			return
		}
		cleanupCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), time.Minute)
		defer cancel()
		for _, copy := range copies {
			createErr = errors.Join(createErr, copy.removeUnregisteredCopy(cleanupCtx, repository.database, code))
		}
	}()
	for _, copy := range copies {
		if err := copy.restore(ctx, conn); err != nil {
			return nil, err
		}
		if err := copy.clearDocuments(ctx, conn); err != nil {
			return nil, err
		}
	}
	for index := range copies {
		if err := copies[index].publish(ctx, conn); err != nil {
			return nil, err
		}
	}
	return registerBusinessYear(ctx, conn, code, description, year, derivedFrom)
}

func (repository *BusinessYearRepository) businessYearDatabaseCopies(ctx context.Context, conn *sql.Conn, code, derivedFrom string) ([]businessYearDatabaseCopy, error) {
	rows, err := conn.QueryContext(ctx, `
		SELECT d.name, d.state, COUNT(f.file_id),
			COALESCE(MAX(CASE WHEN f.type = 0 AND f.file_id = 1 THEN f.name END), N''),
			COALESCE(MAX(CASE WHEN f.type = 1 THEN f.name END), N''),
			COALESCE(MAX(CASE WHEN f.type = 0 AND f.file_id = 1 THEN f.physical_name END), N''),
			COALESCE(MAX(CASE WHEN f.type = 1 THEN f.physical_name END), N'')
		FROM sys.databases d
		LEFT JOIN sys.master_files f ON f.database_id = d.database_id
		WHERE d.source_database_id IS NULL AND d.name COLLATE Latin1_General_100_BIN2 LIKE @pattern
		GROUP BY d.name, d.state
		ORDER BY d.name;`, sql.Named("pattern", "BIRO"+derivedFrom+"[0-9]"))
	if err != nil {
		return nil, fmt.Errorf("list source business year databases: %w", err)
	}
	defer rows.Close()

	var copies []businessYearDatabaseCopy
	var foundDatabase [10]bool
	operationID := strings.ReplaceAll(uuid.NewString(), "-", "")
	for rows.Next() {
		var copy businessYearDatabaseCopy
		var state, fileCount int
		var sourceDataPath, sourceLogPath string
		if err := rows.Scan(&copy.source, &state, &fileCount, &copy.dataName, &copy.logName, &sourceDataPath, &sourceLogPath); err != nil {
			return nil, fmt.Errorf("read source business year database files: %w", err)
		}
		dataSeparator := strings.LastIndexAny(sourceDataPath, `\/`)
		logSeparator := strings.LastIndexAny(sourceLogPath, `\/`)
		if state != 0 || fileCount != 2 || copy.dataName == "" || copy.logName == "" || dataSeparator < 0 || logSeparator < 0 {
			return nil, fmt.Errorf("source database %s must be online with one data file and one log file", copy.source)
		}
		suffix := copy.source[6]
		foundDatabase[suffix-'0'] = true
		copy.destination = "BIRO" + code + string(suffix)
		copy.staging = copy.destination + "_creating_" + operationID
		copy.dataPath = sourceDataPath[:dataSeparator+1] + copy.destination + ".mdf"
		copy.logPath = sourceLogPath[:logSeparator+1] + copy.destination + "_log.LDF"
		copy.backupPath = joinPlatformPath(repository.tempFolder, "Bureaucracy-"+operationID+"-"+copy.source+".bak")
		copies = append(copies, copy)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate source business year databases: %w", err)
	}
	if !foundDatabase[1] || !foundDatabase[3] || !foundDatabase[5] {
		return nil, fmt.Errorf("source business year %s is missing required databases 1, 3 or 5", derivedFrom)
	}
	return copies, nil
}

func (copy businessYearDatabaseCopy) backUp(ctx context.Context, conn *sql.Conn) error {
	_, err := conn.ExecContext(ctx, fmt.Sprintf(`
		IF EXISTS (SELECT 1 FROM sys.dm_os_file_exists(@dataPath) WHERE file_exists = 1 OR file_is_a_directory = 1)
			OR EXISTS (SELECT 1 FROM sys.dm_os_file_exists(@logPath) WHERE file_exists = 1 OR file_is_a_directory = 1)
			THROW 50000, 'A destination database file already exists.', 1;
		BACKUP DATABASE [%s] TO DISK = @backupPath WITH COPY_ONLY, CHECKSUM;`, copy.source),
		sql.Named("dataPath", copy.dataPath), sql.Named("logPath", copy.logPath), sql.Named("backupPath", copy.backupPath))
	if err != nil {
		return fmt.Errorf("back up %s to %s: %w", copy.source, copy.backupPath, err)
	}
	return nil
}

func (copy businessYearDatabaseCopy) removeBackup(ctx context.Context, database *sql.DB) error {
	_, err := database.ExecContext(ctx, `
		IF EXISTS (SELECT 1 FROM sys.dm_os_file_exists(@backupPath) WHERE file_exists = 1)
		BEGIN
			EXEC master.sys.xp_delete_files @backupPath;
			IF EXISTS (SELECT 1 FROM sys.dm_os_file_exists(@backupPath) WHERE file_exists = 1)
				THROW 50000, 'The temporary backup file still exists after cleanup.', 1;
		END;`, sql.Named("backupPath", copy.backupPath))
	if err != nil {
		return fmt.Errorf("remove temporary backup %s: %w", copy.backupPath, err)
	}
	return nil
}

func (copy businessYearDatabaseCopy) restore(ctx context.Context, conn *sql.Conn) error {
	_, err := conn.ExecContext(ctx, fmt.Sprintf(`
		DECLARE @restore nvarchar(max) = N'RESTORE DATABASE [%[1]s] FROM DISK = @path WITH RECOVERY, CHECKSUM, MOVE '
			+ QUOTENAME(@dataName, '''') + N' TO N''' + REPLACE(@dataPath, '''', '''''')
			+ N''', MOVE ' + QUOTENAME(@logName, '''') + N' TO N''' + REPLACE(@logPath, '''', '''''') + N'''';
		EXEC sys.sp_executesql @restore, N'@path nvarchar(4000)', @path = @backupPath;

		ALTER DATABASE [%[1]s] SET READ_WRITE;
		DECLARE @renameData nvarchar(max) = N'ALTER DATABASE [%[1]s] MODIFY FILE (NAME = '
			+ QUOTENAME(@dataName, '''') + N', NEWNAME = [%[2]s])';
		DECLARE @renameLog nvarchar(max) = N'ALTER DATABASE [%[1]s] MODIFY FILE (NAME = '
			+ QUOTENAME(@logName, '''') + N', NEWNAME = [%[2]s_log])';
		IF @dataName <> N'%[2]s' EXEC sys.sp_executesql @renameData;
		IF @logName <> N'%[2]s_log' EXEC sys.sp_executesql @renameLog;`, copy.staging, copy.destination),
		sql.Named("dataName", copy.dataName), sql.Named("logName", copy.logName), sql.Named("dataPath", copy.dataPath),
		sql.Named("logPath", copy.logPath), sql.Named("backupPath", copy.backupPath))
	if err != nil {
		return fmt.Errorf("restore %s as %s: %w", copy.source, copy.destination, err)
	}
	return nil
}

func (copy businessYearDatabaseCopy) clearDocuments(ctx context.Context, conn *sql.Conn) error {
	tables := []struct {
		name           string
		requiredSuffix byte
	}{
		{"RacuniSpecifikacijaPlacila", '5'},
		{"RacuniSpecifikacija", '5'},
		{"Racuni", '5'},
		{"DobropisSpecifikacija", '5'},
		{"Dobropis", '5'},
		{"DobavniceIzdajaSpecifikacija", '5'},
		{"DobavniceIzdaja", '5'},
		{"PredracuniSpecifikacija", '5'},
		{"Predracuni", '5'},
		{"DobavaSpecifikacija", '5'},
		{"Dobava", '5'},
		{"BankaZR", '1'},
		{"BankaZRSaldo", '1'},
	}
	var statement strings.Builder
	for _, table := range tables {
		qualified := fmt.Sprintf("[%s].[dbo].[%s]", copy.staging, table.name)
		if copy.destination[6] != table.requiredSuffix {
			fmt.Fprintf(&statement, "IF OBJECT_ID(N'%[1]s', N'U') IS NOT NULL EXEC(N'TRUNCATE TABLE %[1]s');\n", qualified)
			continue
		}
		fmt.Fprintf(&statement, "TRUNCATE TABLE %s;\n", qualified)
	}
	if _, err := conn.ExecContext(ctx, statement.String()); err != nil {
		return fmt.Errorf("clear documents in %s: %w", copy.destination, err)
	}
	return nil
}

func (copy *businessYearDatabaseCopy) publish(ctx context.Context, conn *sql.Conn) error {
	if err := conn.QueryRowContext(ctx, "SELECT DB_ID(@staging)", sql.Named("staging", copy.staging)).Scan(&copy.stagingID); err != nil {
		return fmt.Errorf("identify restored database %s: %w", copy.staging, err)
	}
	if _, err := conn.ExecContext(ctx, fmt.Sprintf("ALTER DATABASE [%s] MODIFY NAME = [%s];", copy.staging, copy.destination)); err != nil {
		return fmt.Errorf("rename restored database to %s: %w", copy.destination, err)
	}
	return nil
}

func (copy businessYearDatabaseCopy) removeUnregisteredCopy(ctx context.Context, database *sql.DB, code string) error {
	_, err := database.ExecContext(ctx, fmt.Sprintf(`
		USE [master];
		IF DB_ID(N'%[1]s') IS NOT NULL
			DROP DATABASE [%[1]s];
		IF DB_ID(N'%[2]s') = @stagingID
			AND NOT EXISTS (SELECT 1 FROM [Birokrat].[dbo].[PoslovnaLeta] WHERE Oznaka = @code)
			DROP DATABASE [%[2]s];`, copy.staging, copy.destination),
		sql.Named("stagingID", copy.stagingID), sql.Named("code", code))
	if err != nil {
		return fmt.Errorf("clean up restored database %s (%s): %w", copy.destination, copy.staging, err)
	}
	return nil
}

func registerBusinessYear(ctx context.Context, conn *sql.Conn, code, description string, year int, derivedFrom string) (*BusinessYear, error) {
	var saved BusinessYear
	err := conn.QueryRowContext(ctx, `
		SET NOCOUNT ON;
		SET XACT_ABORT ON;
		BEGIN TRANSACTION;
		IF EXISTS (SELECT 1 FROM [Birokrat].[dbo].[PoslovnaLeta] WITH (UPDLOCK, HOLDLOCK) WHERE Oznaka = @code)
			THROW 50000, 'The business year code is already registered.', 1;

		DECLARE @settings nvarchar(max);
		SELECT @settings = STRING_AGG(CONVERT(nvarchar(max), QUOTENAME(c.name)), N',')
		FROM [Birokrat].sys.columns c
		JOIN [Birokrat].sys.tables t ON t.object_id = c.object_id
		JOIN [Birokrat].sys.schemas s ON s.schema_id = t.schema_id
		WHERE s.name = N'dbo' AND t.name = N'PoslovnaLeta'
			AND c.is_identity = 0 AND c.is_computed = 0 AND c.is_hidden = 0
			AND c.generated_always_type = 0 AND c.system_type_id <> 189
			AND c.name NOT IN (N'Oznaka', N'Opis', N'LetoPoslovanja', N'IzhajaIz',
				N'IzkajaIzOznaka', N'IzkajaIzOpis', N'ZapriLeto', N'DatumVnosa');
		DECLARE @insert nvarchar(max) =
			N'INSERT INTO [Birokrat].[dbo].[PoslovnaLeta]
				(Oznaka, Opis, LetoPoslovanja, IzhajaIz, IzkajaIzOznaka, IzkajaIzOpis, ZapriLeto, DatumVnosa, ' + @settings + N')
			SELECT @code, @description, @year, LEFT(CONCAT(@source, N''  '', Opis), 50), @source, Opis, 0,
				REPLACE(CONVERT(varchar(8), GETDATE(), 3), ''/'', '''') + REPLACE(CONVERT(varchar(5), GETDATE(), 108), '':'', ''''),
				' + @settings + N'
			FROM [Birokrat].[dbo].[PoslovnaLeta] WITH (HOLDLOCK) WHERE Oznaka = @source;
			IF @@ROWCOUNT <> 1 THROW 50000, ''Expected one source business year.'', 1;';
		EXEC sys.sp_executesql @insert,
			N'@code nvarchar(2), @description nvarchar(50), @year int, @source nvarchar(2)',
			@code, @description, @year, @source;
		COMMIT TRANSACTION;
		SELECT Oznaka, Opis, LetoPoslovanja, IzhajaIz FROM [Birokrat].[dbo].[PoslovnaLeta] WHERE Oznaka = @code;`,
		sql.Named("code", code), sql.Named("description", description), sql.Named("year", year), sql.Named("source", derivedFrom),
	).Scan(&saved.Code, &saved.Description, &saved.Year, &saved.DerivedFrom)
	if err != nil {
		return nil, fmt.Errorf("register business year %s: %w", code, err)
	}
	return &saved, nil
}
