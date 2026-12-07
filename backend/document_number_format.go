package main

import (
	"fmt"
	"regexp"
	"strings"
)

var documentNumberRangePattern = regexp.MustCompile(`^[0-9]{1,5}$`)

func normalizeDocumentNumberBound(value *string, field string) (string, error) {
	if value == nil {
		return "", nil
	}
	number := strings.TrimSpace(*value)
	if number == "" {
		return "", nil
	}
	if !documentNumberRangePattern.MatchString(number) {
		return "", fmt.Errorf("%s must contain 1 to 5 digits", field)
	}
	return strings.Repeat("0", 5-len(number)) + number, nil
}

func formatMoneyAmount(value float64) string {
	formatted := fmt.Sprintf("%.2f", value)
	if formatted == "-0.00" || formatted == "-0,00" {
		return "0,00"
	}
	return strings.Replace(formatted, ".", ",", 1)
}

func formatQuantity(value float64) string {
	if value == float64(int64(value)) {
		return fmt.Sprintf("%d", int64(value))
	}
	return strings.TrimRight(strings.TrimRight(strings.Replace(fmt.Sprintf("%.3f", value), ".", ",", 1), "0"), ",")
}

func formatPercentage(value float64) string {
	return formatQuantity(value) + " %"
}
