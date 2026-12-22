import { lazy } from "react";

export const BusinessYearsPage = lazy(() => import("./BusinessYearsPage"));
export const AddBusinessYearPage = lazy(() => import("./AddBusinessYearPage"));
export const BankStatementSearchPage = lazy(
    () => import("./BankStatementSearchPage"),
);
export const BankStatementPage = lazy(
    () => import("./bank-statement/BankStatementPage"),
);
export const ImportBankStatementsPage = lazy(
    () => import("./bank-statement/ImportBankStatementsPage"),
);
export const CustomerSearchPage = lazy(() => import("./CustomerSearchPage"));
export const CustomerPage = lazy(() => import("./customer/CustomerPage"));
export const LayoutPage = lazy(() => import("./layout/LayoutPage"));
export const InvoiceSearchPage = lazy(
    () => import("./InvoiceSearchPage"),
);
export const GoodsReceiptSearchPage = lazy(
    () => import("./GoodsReceiptSearchPage"),
);
export const GoodsReceiptPage = lazy(
    () => import("./goods-receipt/GoodsReceiptPage"),
);
export const InvoicePage = lazy(() => import("./invoice/InvoicePage"));
export const CreditNoteSearchPage = lazy(() => import("./CreditNoteSearchPage"));
export const CreditNotePage = lazy(() => import("./credit-note/CreditNotePage"));
export const InventoryItemSearchPage = lazy(
    () => import("./InventoryItemSearchPage"),
);
export const InventoryItemPage = lazy(
    () => import("./inventory-item/InventoryItemPage"),
);
export const PriceQuoteSearchPage = lazy(
    () => import("./price-quote-search/PriceQuoteSearchPage"),
);
export const PriceQuotePage = lazy(
    () => import("./price-quote/PriceQuotePage"),
);
export const DeliveryNoteSearchPage = lazy(
    () => import("./delivery-note-search/DeliveryNoteSearchPage"),
);
export const DeliveryNotePage = lazy(
    () => import("./delivery-note/DeliveryNotePage"),
);
export const ProductSearchPage = lazy(() => import("./ProductSearchPage"));
export const PurchasePredictionSearchPage = lazy(
    () => import("./PurchasePredictionSearchPage"),
);
export const ProductPage = lazy(() => import("./product/ProductPage"));
export const ExportDataPage = lazy(() => import("./ExportDataPage"));
