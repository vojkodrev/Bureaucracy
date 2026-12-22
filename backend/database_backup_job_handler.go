package main

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/microsoft/go-mssqldb"
)

const databaseBackupJobName = "database_backup"

type DatabaseBackupJobHandler struct {
	database     *sql.DB
	backupFolder string
}

func NewDatabaseBackupJobHandler(database *sql.DB, config *AppConfig) *DatabaseBackupJobHandler {
	return &DatabaseBackupJobHandler{database: database, backupFolder: normalizePlatformPath(config.MSSQLBackupFolder)}
}

func (handler *DatabaseBackupJobHandler) Name() string {
	return databaseBackupJobName
}

func (handler *DatabaseBackupJobHandler) Handle(ctx context.Context) error {
	if strings.TrimSpace(handler.backupFolder) == "" {
		return fmt.Errorf("MSSQL_BACKUP_FOLDER is not configured")
	}
	if err := handler.ensureBackupFolder(ctx); err != nil {
		return err
	}

	rows, err := handler.database.QueryContext(ctx, `
SELECT [name]
FROM sys.databases
WHERE database_id > 4
  AND [state] = 0
  AND source_database_id IS NULL
ORDER BY [name];`)
	if err != nil {
		return fmt.Errorf("list databases for backup: %w", err)
	}

	var databaseNames []string
	for rows.Next() {
		var databaseName string
		if err := rows.Scan(&databaseName); err != nil {
			rows.Close()
			return fmt.Errorf("read database name for backup: %w", err)
		}
		databaseNames = append(databaseNames, databaseName)
	}
	if err := rows.Close(); err != nil {
		return fmt.Errorf("close database list: %w", err)
	}
	if err := rows.Err(); err != nil {
		return fmt.Errorf("iterate databases for backup: %w", err)
	}

	fullBackupDay := time.Now().Weekday() == time.Sunday
	var backupErrors []error
	for _, databaseName := range databaseNames {
		if ctx.Err() != nil {
			break
		}
		if err := handler.backupDatabase(ctx, databaseName, fullBackupDay); err != nil {
			backupErrors = append(backupErrors, err)
		}
	}
	return errors.Join(append(backupErrors, ctx.Err())...)
}

func (handler *DatabaseBackupJobHandler) backupDatabase(ctx context.Context, databaseName string, fullBackupDay bool) error {
	filename := safeFilenamePart(databaseName, "database")
	var backupPath string
	if !fullBackupDay {
		differentialPath, err := handler.verifiedDifferentialBackupPath(ctx, databaseName, filename)
		if err != nil {
			return fmt.Errorf("check full backup for database %q: %w", databaseName, err)
		}
		backupPath = differentialPath
	}

	backupOptions := "DIFFERENTIAL, CHECKSUM"
	makeFullBackup := backupPath == ""
	if makeFullBackup {
		version, err := uuid.NewRandom()
		if err != nil {
			return fmt.Errorf("generate backup version for database %q: %w", databaseName, err)
		}
		backupPath = joinPlatformPath(handler.backupFolder, filename+"-"+version.String()+".bak")
		backupOptions = "CHECKSUM"
	}
	if _, err := handler.database.ExecContext(ctx, `
DECLARE @statement nvarchar(max) =
    N'BACKUP DATABASE ' + QUOTENAME(@database_name) +
    N' TO DISK = @path WITH ' + @options;
EXEC sys.sp_executesql
    @statement,
    N'@path nvarchar(4000)',
    @path = @backup_path;`,
		sql.Named("database_name", databaseName),
		sql.Named("backup_path", backupPath),
		sql.Named("options", backupOptions),
	); err != nil {
		return fmt.Errorf("back up database %q to %q: %w", databaseName, backupPath, err)
	}
	if makeFullBackup {
		if err := handler.verifyBackup(ctx, backupPath, 1); err != nil {
			return fmt.Errorf("verify new full backup for database %q at %q: %w", databaseName, backupPath, err)
		}
	}

	return nil
}

func (handler *DatabaseBackupJobHandler) verifiedDifferentialBackupPath(ctx context.Context, databaseName, filename string) (string, error) {
	var fullBackupID mssql.NullUniqueIdentifier
	var fullBackupPosition sql.NullInt32
	var fullBackupPath sql.NullString
	err := handler.database.QueryRowContext(ctx, `
WITH latest_full AS (
    SELECT TOP (1) media_set_id, backup_set_uuid, position
    FROM msdb.dbo.backupset
    WHERE database_name = @database_name
      AND [type] = 'D'
      AND is_copy_only = 0
    ORDER BY backup_finish_date DESC, backup_set_id DESC
)
SELECT latest_full.backup_set_uuid, latest_full.position, media.physical_device_name
FROM latest_full
LEFT JOIN msdb.dbo.backupmediafamily AS media
    ON media.media_set_id = latest_full.media_set_id
   AND media.family_sequence_number = 1
   AND media.mirror = 0
   AND media.device_type = 2;`,
		sql.Named("database_name", databaseName),
	).Scan(&fullBackupID, &fullBackupPosition, &fullBackupPath)
	if err == sql.ErrNoRows {
		return "", nil
	}
	if err != nil {
		return "", err
	}
	if !fullBackupID.Valid || !fullBackupPosition.Valid || !fullBackupPath.Valid {
		return "", nil
	}

	fullPath := fullBackupPath.String
	legacyFullPath := joinPlatformPath(handler.backupFolder, filename+".bak")
	if fullPath != legacyFullPath {
		prefix := joinPlatformPath(handler.backupFolder, filename+"-")
		versionText, hasPrefix := strings.CutPrefix(fullPath, prefix)
		versionText, hasSuffix := strings.CutSuffix(versionText, ".bak")
		version, err := uuid.Parse(versionText)
		if !hasPrefix || !hasSuffix || err != nil || version.String() != versionText {
			return "", nil
		}
	}
	if !handler.hasVerifiedFullBackup(ctx, fullPath, fullBackupPosition.Int32, fullBackupID.UUID) {
		return "", ctx.Err()
	}
	return strings.TrimSuffix(fullPath, ".bak") + ".diff.bak", nil
}

func (handler *DatabaseBackupJobHandler) hasVerifiedFullBackup(ctx context.Context, path string, position int32, expectedID mssql.UniqueIdentifier) bool {
	parameters := []any{sql.Named("path", path), sql.Named("position", position)}
	rows, err := handler.database.QueryContext(ctx, `
RESTORE HEADERONLY FROM DISK = @path WITH FILE = @position, STOP_ON_ERROR;`, parameters...)
	if err != nil {
		return false
	}
	defer rows.Close()

	columns, err := rows.Columns()
	if err != nil || !rows.Next() {
		return false
	}
	var actualID mssql.NullUniqueIdentifier
	var ignored any
	destinations := make([]any, len(columns))
	for index, column := range columns {
		destinations[index] = &ignored
		if column == "BackupSetGUID" {
			destinations[index] = &actualID
		}
	}
	if err := rows.Scan(destinations...); err != nil || !actualID.Valid || actualID.UUID != expectedID {
		return false
	}
	if rows.Next() || rows.Err() != nil {
		return false
	}

	return handler.verifyBackup(ctx, path, position) == nil
}

func (handler *DatabaseBackupJobHandler) verifyBackup(ctx context.Context, path string, position int32) error {
	_, err := handler.database.ExecContext(ctx, `
RESTORE VERIFYONLY FROM DISK = @path WITH FILE = @position, STOP_ON_ERROR;`,
		sql.Named("path", path), sql.Named("position", position),
	)
	return err
}

func (handler *DatabaseBackupJobHandler) ensureBackupFolder(ctx context.Context) error {
	if _, err := handler.database.ExecContext(ctx, `
CREATE TABLE #backup_path_info (
    file_exists int,
    is_directory int,
    parent_directory_exists int
);

INSERT INTO #backup_path_info
EXEC master.dbo.xp_fileexist @backup_folder;

IF NOT EXISTS (SELECT 1 FROM #backup_path_info WHERE is_directory = 1)
    EXEC master.dbo.xp_create_subdir @backup_folder;`,
		sql.Named("backup_folder", handler.backupFolder),
	); err != nil {
		return fmt.Errorf("ensure backup folder %q exists: %w", handler.backupFolder, err)
	}
	return nil
}
