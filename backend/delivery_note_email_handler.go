package main

import (
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
)

type DeliveryNoteEmailHandler struct {
	notes         *DeliveryNoteRepository
	customers     *CustomerRepository
	businessYears *BusinessYearRepository
	generator     *DeliveryNotePrintGenerator
	sender        EmailSender
}

func NewDeliveryNoteEmailHandler(
	notes *DeliveryNoteRepository,
	customers *CustomerRepository,
	businessYears *BusinessYearRepository,
	generator *DeliveryNotePrintGenerator,
	sender EmailSender,
) *DeliveryNoteEmailHandler {
	return &DeliveryNoteEmailHandler{
		notes: notes, customers: customers, businessYears: businessYears, generator: generator, sender: sender,
	}
}

func (handler *DeliveryNoteEmailHandler) Send(context *gin.Context) {
	request, ok := parseDocumentEmailRequest(context)
	if !ok {
		return
	}
	number := strings.TrimSpace(context.Param("deliveryNoteNumber"))
	businessYear := strings.TrimSpace(context.PostForm("businessYear"))
	if number == "" || !businessYearPattern.MatchString(businessYear) {
		context.JSON(http.StatusBadRequest, gin.H{"error": "a valid delivery note number and business year are required"})
		return
	}

	ctx := context.Request.Context()
	year, err := handler.businessYears.GetByCode(ctx, businessYear)
	if err != nil {
		context.JSON(http.StatusInternalServerError, gin.H{"error": "could not load the business year"})
		return
	}
	if year == nil || year.Year == nil {
		context.JSON(http.StatusNotFound, gin.H{"error": "business year not found"})
		return
	}
	note, err := handler.notes.GetByNumber(ctx, businessYear, number)
	if err != nil {
		context.JSON(http.StatusInternalServerError, gin.H{"error": "could not load the delivery note"})
		return
	}
	if note == nil {
		context.JSON(http.StatusNotFound, gin.H{"error": "delivery note not found"})
		return
	}

	storedRecipient := ""
	if customerCode := trimmedString(note.CustomerCode); customerCode != "" {
		customer, err := handler.customers.GetByID(ctx, businessYear, customerCode)
		if err != nil {
			context.JSON(http.StatusInternalServerError, gin.H{"error": "could not load the delivery note customer"})
			return
		}
		if customer != nil {
			storedRecipient = trimmedString(customer.Email)
		}
	}

	pdf, err := handler.generator.Generate(ctx, note, *year.Year)
	if err != nil {
		context.JSON(http.StatusInternalServerError, gin.H{"error": "could not generate the delivery note PDF"})
		return
	}
	sendDocumentEmail(context, handler.sender, request, EmailAttachment{
		Filename:    deliveryNotePDFFilename(note, *year.Year),
		ContentType: "application/pdf",
		Data:        pdf,
	}, storedRecipient)
}
