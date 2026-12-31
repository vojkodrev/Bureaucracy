import ErrorAlert from "@/components/ErrorAlert";
import type { ComponentMode } from "@/lib/component-mode";
import type { InventoryItem } from "@/lib/inventory-item-types";
import GoodsReceiptConversionDialog from "@/pages/goods-receipt/GoodsReceiptConversionDialog";
import { useInventoryItemReceiptDialog } from "./hooks/useInventoryItemReceiptDialog";
import { useInventoryItemSearchResults } from "./hooks/useInventoryItemSearchResults";
import { useInventoryItemSearchState } from "./hooks/useInventoryItemSearchState";
import InventoryItemSearchForm from "./InventoryItemSearchForm";
import InventoryItemListResults from "./InventoryItemListResults";
import InventoryItemLowStockResults from "./InventoryItemLowStockResults";

type InventoryItemSearchProps = {
    mode: ComponentMode;
    showSearchFields?: boolean;
    similarName?: string;
    onInventoryItemSelect?: (item: InventoryItem) => void;
};

export default function InventoryItemSearch({
    mode,
    showSearchFields = true,
    similarName,
    onInventoryItemSelect,
}: InventoryItemSearchProps) {
    const { openReceipt, receiptDialog } = useInventoryItemReceiptDialog();
    const searchState = useInventoryItemSearchState(mode, similarName);
    const { isPage, search, searchKey } = searchState;
    const { itemPage, items, isLoading, error } = useInventoryItemSearchResults(
        search,
        searchKey,
        similarName,
    );

    return (
        <div className="p-4">
            {error && (
                <div className="mb-6 max-w-2xl">
                    <ErrorAlert
                        title="Inventory items could not be loaded"
                        description="The inventory item search could not be completed."
                        error={error}
                    />
                </div>
            )}
            {showSearchFields && (
                <InventoryItemSearchForm
                    key={searchKey}
                    search={search}
                    showResultsView={isPage}
                    isLoading={isLoading}
                    onSubmit={searchState.updateSearch}
                    onReset={searchState.clearSearch}
                />
            )}
            {!error && search.resultsView === "itemList" && (
                <InventoryItemListResults
                    search={search}
                    itemPage={itemPage}
                    items={items}
                    isLoading={isLoading}
                    mode={mode}
                    showSearchFields={showSearchFields}
                    onPageChange={(page) =>
                        searchState.changePage(page, itemPage?.pageSize)
                    }
                    onPageSizeChange={searchState.changePageSize}
                    onSort={searchState.changeSort}
                    onInventoryItemSelect={onInventoryItemSelect}
                />
            )}
            {!error && search.resultsView === "lowStock" && (
                <InventoryItemLowStockResults
                    onAddToReceipt={isPage ? openReceipt : undefined}
                    search={search}
                    itemPage={itemPage}
                    items={items}
                    isLoading={isLoading}
                    mode={mode}
                    showSearchFields={showSearchFields}
                    onPageChange={(page) =>
                        searchState.changePage(page, itemPage?.pageSize)
                    }
                    onPageSizeChange={searchState.changePageSize}
                    onSort={searchState.changeSort}
                    onInventoryItemSelect={onInventoryItemSelect}
                />
            )}
            {isPage && receiptDialog && (
                <GoodsReceiptConversionDialog
                    key={receiptDialog.item.id}
                    source="Inventory item"
                    items={[{
                        productCode: receiptDialog.item.productCode,
                        productName: receiptDialog.item.name,
                        quantity: receiptDialog.item.currentStock == null ? null : Math.abs(receiptDialog.item.currentStock),
                    }]}
                    open={receiptDialog.open}
                    onMinimize={receiptDialog.onMinimize}
                    onClose={receiptDialog.onClose}
                />
            )}
        </div>
    );
}
