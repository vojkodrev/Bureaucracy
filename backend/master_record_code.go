package main

import (
	"context"
	"database/sql"
	"fmt"
)

func lockMasterRecordCode(ctx context.Context, tx *sql.Tx, databaseName, tableName, codeColumn string, id int) (sql.NullString, error) {
	query := fmt.Sprintf(`SELECT [%s] FROM [%s].[dbo].[%s] WITH (UPDLOCK, HOLDLOCK) WHERE RecNo=@id`,
		codeColumn, databaseName, tableName)
	var code sql.NullString
	err := tx.QueryRowContext(ctx, query, sql.Named("id", id)).Scan(&code)
	return code, err
}
