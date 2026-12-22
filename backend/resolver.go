package main

//go:generate go tool gqlgen generate

type Resolver struct {
	BusinessYearRepository *BusinessYearRepository
	BankStatements         *BankStatementRepository
	CountryRepository      *CountryRepository
	Customers              *CustomerRepository
	Invoices               *InvoiceRepository
	FURSSOAPRequests       *FURSSOAPRequestRepository
	CreditNotes            *CreditNoteRepository
	InventoryItems         *InventoryItemRepository
	GoodsReceipts          *GoodsReceiptRepository
	PriceQuotes            *PriceQuoteRepository
	DeliveryNotes          *DeliveryNoteRepository
	Products               *ProductRepository
	PurchasePredictions    *PurchasePredictionRepository
	Storages               *StorageRepository
	TaxCodeRepository      *TaxCodeRepository
	TextTemplates          *TextTemplateRepository
}

func NewResolver(
	businessYears *BusinessYearRepository,
	bankStatements *BankStatementRepository,
	countries *CountryRepository,
	customers *CustomerRepository,
	invoices *InvoiceRepository,
	fursSOAPRequests *FURSSOAPRequestRepository,
	creditNotes *CreditNoteRepository,
	inventoryItems *InventoryItemRepository,
	goodsReceipts *GoodsReceiptRepository,
	priceQuotes *PriceQuoteRepository,
	deliveryNotes *DeliveryNoteRepository,
	products *ProductRepository,
	purchasePredictions *PurchasePredictionRepository,
	storages *StorageRepository,
	taxCodes *TaxCodeRepository,
	textTemplates *TextTemplateRepository,
) *Resolver {
	return &Resolver{
		BusinessYearRepository: businessYears,
		BankStatements:         bankStatements,
		CountryRepository:      countries,
		Customers:              customers,
		Invoices:               invoices,
		FURSSOAPRequests:       fursSOAPRequests,
		CreditNotes:            creditNotes,
		InventoryItems:         inventoryItems,
		GoodsReceipts:          goodsReceipts,
		PriceQuotes:            priceQuotes,
		DeliveryNotes:          deliveryNotes,
		Products:               products,
		PurchasePredictions:    purchasePredictions,
		Storages:               storages,
		TaxCodeRepository:      taxCodes,
		TextTemplates:          textTemplates,
	}
}
