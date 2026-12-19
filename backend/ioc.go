package main

import "go.uber.org/fx"

// CoreProviders contains constructors shared by the application. Add new
// services here as the backend grows.
func CoreProviders() fx.Option {
	return fx.Options(
		fx.Provide(NewAppConfig),
		fx.Provide(NewAuthMiddleware),
		fx.Provide(NewDatabase),
		fx.Provide(NewTextTemplateRepository),
		fx.Provide(NewDatabaseMigrator),
		fx.Provide(NewDatabaseBackupJobHandler),
		fx.Provide(NewFileStorageCleanupJobHandler),
		fx.Provide(NewPurchasePredictorRunner),
		fx.Provide(NewPurchasePredictorTrainingJobHandler),
		fx.Provide(NewPurchasePredictorPredictionJobHandler),
		fx.Provide(NewPurchasePredictionCleanupJobHandler),
		fx.Provide(NewCodeReviewJobHandler),
		fx.Provide(NewCronServer),
		fx.Provide(NewBusinessYearRepository),
		fx.Provide(NewBankStatementRepository),
		fx.Provide(NewBankStatementImportHandler),
		fx.Provide(NewBankStatementReportGenerator),
		fx.Provide(NewBankStatementReportHandler),
		fx.Provide(NewCountryRepository),
		fx.Provide(NewCustomerRepository),
		fx.Provide(NewInvoiceRepository),
		fx.Provide(NewCreditNoteRepository),
		fx.Provide(NewInvoiceTaxConfirmationRepository),
		fx.Provide(NewFURSSOAPRequestRepository),
		fx.Provide(NewFURSClient),
		fx.Provide(NewInvoiceTaxConfirmationHandler),
		fx.Provide(NewInventoryItemRepository),
		fx.Provide(NewGoodsReceiptRepository),
		fx.Provide(NewFileHandler),
		fx.Provide(NewPriceQuoteRepository),
		fx.Provide(NewDeliveryNoteRepository),
		fx.Provide(NewHTMLPDFRenderer),
		fx.Provide(NewInvoicePrintGenerator),
		fx.Provide(NewInvoicePrintHandler),
		fx.Provide(NewCreditNotePrintHandler),
		fx.Provide(NewInvoiceXMLGenerator),
		fx.Provide(NewInvoiceXMLHandler),
		fx.Provide(NewInvoiceHalcomGenerator),
		fx.Provide(NewInvoiceHalcomHandler),
		fx.Provide(NewPriceQuotePrintGenerator),
		fx.Provide(NewPriceQuotePrintHandler),
		fx.Provide(NewDeliveryNotePrintGenerator),
		fx.Provide(NewDeliveryNotePrintHandler),
		fx.Provide(NewInvoiceReportGenerator),
		fx.Provide(NewInvoiceCustomerReportGenerator),
		fx.Provide(NewInvoiceReportHandler),
		fx.Provide(NewInvoiceReminderGenerator),
		fx.Provide(NewInvoiceReminderHandler),
		fx.Provide(NewInvoiceReminderEmailHandler),
		fx.Provide(NewEmailSender),
		fx.Provide(NewInvoiceEmailHandler),
		fx.Provide(NewCreditNoteEmailHandler),
		fx.Provide(NewPriceQuoteEmailHandler),
		fx.Provide(NewDeliveryNoteEmailHandler),
		fx.Provide(NewAccountingExportRepository),
		fx.Provide(NewAccountingExportHandler),
		fx.Provide(NewProductRepository),
		fx.Provide(NewPurchasePredictionRepository),
		fx.Provide(NewPurchasePredictionReportGenerator),
		fx.Provide(NewPurchasePredictionReportHandler),
		fx.Provide(NewStorageRepository),
		fx.Provide(NewTaxCodeRepository),
		fx.Provide(NewResolver),
		fx.Provide(NewHTTPServer),
		fx.Provide(NewApplication),
	)
}

// CoreInvocations wires lifecycle hooks and other application entry points.
func CoreInvocations() fx.Option {
	return fx.Options(
		fx.Invoke(RegisterDatabaseLifecycle),
		fx.Invoke(RegisterDatabaseMigrationLifecycle),
		fx.Invoke(RegisterCronServerLifecycle),
		fx.Invoke(RegisterApplicationLifecycle),
		fx.Invoke(RegisterHTTPServerLifecycle),
	)
}

func NewIOC(options ...fx.Option) *fx.App {
	baseOptions := []fx.Option{
		CoreProviders(),
		CoreInvocations(),
	}

	return fx.New(append(baseOptions, options...)...)
}
