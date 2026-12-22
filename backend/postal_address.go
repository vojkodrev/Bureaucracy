package main

import (
	"fmt"
	"regexp"
	"strings"
	"unicode"
	"unicode/utf16"
)

var postalCodePrefix = regexp.MustCompile(`(?i)^([a-z][0-9][a-z] +[0-9][a-z][0-9]|[a-z]{1,2}[0-9][a-z0-9]? +[0-9][a-z]{2}|[a-z0-9-]{3,10})(?:\s|$)`)

func joinPostalCodeAndCity(postalCode, city *string) (string, error) {
	location := strings.TrimSpace(trimmedString(postalCode) + " " + trimmedString(city))
	if len(utf16.Encode([]rune(location))) > 32 {
		return "", fmt.Errorf("customer postal code and city must fit within 32 characters combined")
	}
	return location, nil
}

func splitPostalCodeAndCity(location, fallbackPostalCode *string) (*string, *string) {
	city := trimmedString(location)
	if city == "" {
		return fallbackPostalCode, nil
	}
	postalCode := trimmedString(fallbackPostalCode)
	if city == postalCode {
		return &postalCode, nil
	}
	if cityOnly := cityWithoutPostalCode(city, postalCode); cityOnly != city {
		return &postalCode, &cityOnly
	}
	match := postalCodePrefix.FindStringSubmatch(city)
	if match == nil || !strings.ContainsAny(match[1], "0123456789") {
		return fallbackPostalCode, &city
	}
	postalCode = match[1]
	city = strings.TrimSpace(city[len(postalCode):])
	if city == "" {
		return &postalCode, nil
	}
	return &postalCode, &city
}

func cityWithoutPostalCode(city, postalCode string) string {
	city = strings.TrimSpace(city)
	postalCode = strings.TrimSpace(postalCode)
	if postalCode == "" || !strings.HasPrefix(city, postalCode) {
		return city
	}

	remainder := city[len(postalCode):]
	trimmedRemainder := strings.TrimLeftFunc(remainder, unicode.IsSpace)
	if len(trimmedRemainder) == len(remainder) {
		return city
	}
	return trimmedRemainder
}
