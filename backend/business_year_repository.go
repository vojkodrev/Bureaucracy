package main

import (
	"context"
	"database/sql"
	"fmt"
	"strings"
)

type BusinessYearRepository struct {
	database   *sql.DB
	tempFolder string
}

func NewBusinessYearRepository(database *sql.DB, config *AppConfig) *BusinessYearRepository {
	return &BusinessYearRepository{database: database, tempFolder: normalizePlatformPath(config.MSSQLBusinessYearTempFolder)}
}

func (repository *BusinessYearRepository) GetByCode(
	ctx context.Context,
	code string,
) (*BusinessYear, error) {
	code = strings.TrimSpace(code)
	if code == "" {
		return nil, fmt.Errorf("business year code is required")
	}

	businessYear := &BusinessYear{}
	err := repository.database.QueryRowContext(ctx, `
		SELECT
			Oznaka,
			Opis,
			LetoPoslovanja,
			IzhajaIz
		FROM [Birokrat].[dbo].[PoslovnaLeta]
		WHERE Oznaka = @code`,
		sql.Named("code", code),
	).Scan(
		&businessYear.Code,
		&businessYear.Description,
		&businessYear.Year,
		&businessYear.DerivedFrom,
	)
	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("get business year: %w", err)
	}
	return businessYear, nil
}

func (repository *BusinessYearRepository) GetByCalendarYear(
	ctx context.Context,
	year int,
) (*BusinessYear, error) {
	if year < 1 || year > 9999 {
		return nil, fmt.Errorf("calendar year must be between 1 and 9999")
	}

	rows, err := repository.database.QueryContext(ctx, `
		SELECT TOP (2)
			Oznaka,
			Opis,
			LetoPoslovanja,
			IzhajaIz
		FROM [Birokrat].[dbo].[PoslovnaLeta]
		WHERE LetoPoslovanja = @year`,
		sql.Named("year", year),
	)
	if err != nil {
		return nil, fmt.Errorf("get business year by calendar year: %w", err)
	}
	defer rows.Close()

	var businessYear *BusinessYear
	for rows.Next() {
		if businessYear != nil {
			return nil, fmt.Errorf("multiple business years found for calendar year %d", year)
		}
		businessYear = &BusinessYear{}
		if err := rows.Scan(
			&businessYear.Code,
			&businessYear.Description,
			&businessYear.Year,
			&businessYear.DerivedFrom,
		); err != nil {
			return nil, fmt.Errorf("get business year by calendar year: %w", err)
		}
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("get business year by calendar year: %w", err)
	}
	return businessYear, nil
}

func (repository *BusinessYearRepository) List(
	ctx context.Context,
	sortBy *string,
	sortDirection *string,
	page int,
	pageSize int,
) (*BusinessYearPage, error) {
	if page < 1 {
		return nil, fmt.Errorf("page must be at least 1")
	}
	if pageSize < 1 || pageSize > 10000 {
		return nil, fmt.Errorf("pageSize must be between 1 and 10000")
	}
	orderBy, err := businessYearOrderBy(sortBy, sortDirection)
	if err != nil {
		return nil, err
	}

	var totalCount int
	if err := repository.database.QueryRowContext(ctx, `
		SELECT COUNT(*)
		FROM [Birokrat].[dbo].[PoslovnaLeta]`).Scan(&totalCount); err != nil {
		return nil, fmt.Errorf("count business years: %w", err)
	}

	rows, err := repository.database.QueryContext(ctx, `
		SELECT
			Oznaka,
			Opis,
			LetoPoslovanja,
			IzhajaIz
		FROM [Birokrat].[dbo].[PoslovnaLeta]
		ORDER BY `+orderBy+`
		OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY`,
		sql.Named("offset", (page-1)*pageSize),
		sql.Named("pageSize", pageSize),
	)
	if err != nil {
		return nil, fmt.Errorf("list business years: %w", err)
	}
	defer rows.Close()

	businessYears := make([]*BusinessYear, 0)
	for rows.Next() {
		businessYear := &BusinessYear{}
		if err := rows.Scan(
			&businessYear.Code,
			&businessYear.Description,
			&businessYear.Year,
			&businessYear.DerivedFrom,
		); err != nil {
			return nil, fmt.Errorf("scan business year: %w", err)
		}
		businessYears = append(businessYears, businessYear)
	}

	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("read business years: %w", err)
	}

	totalPages := 0
	if totalCount > 0 {
		totalPages = (totalCount + pageSize - 1) / pageSize
	}

	return &BusinessYearPage{
		BusinessYears: businessYears,
		TotalCount:    totalCount,
		Page:          page,
		PageSize:      pageSize,
		TotalPages:    totalPages,
	}, nil
}

func businessYearOrderBy(sortBy *string, sortDirection *string) (string, error) {
	if sortBy == nil && sortDirection == nil {
		return "Oznaka", nil
	}
	if sortBy == nil || sortDirection == nil {
		return "", fmt.Errorf("sortBy and sortDirection must be provided together")
	}

	columns := map[string]string{
		"code":        "Oznaka",
		"description": "Opis",
		"year":        "LetoPoslovanja",
		"derivedFrom": "IzhajaIz",
	}
	column, ok := columns[*sortBy]
	if !ok {
		return "", fmt.Errorf("invalid business year sort column %q", *sortBy)
	}
	direction := strings.ToUpper(*sortDirection)
	if direction != "ASC" && direction != "DESC" {
		return "", fmt.Errorf("sortDirection must be asc or desc")
	}
	if column == "Oznaka" {
		return column + " " + direction, nil
	}
	return column + " " + direction + ", Oznaka " + direction, nil
}
