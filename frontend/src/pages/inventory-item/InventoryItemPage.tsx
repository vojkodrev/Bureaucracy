import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import DuplicateIdentifierAlert from "@/components/DuplicateIdentifierAlert";
import {
    AlertDialog,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useRecordDelete } from "@/hooks/useRecordDelete";
import InventoryItemDetails from "./InventoryItemDetails";
import InventoryItemErrors from "./InventoryItemErrors";
import InventoryItemMenu from "./InventoryItemMenu";
import InventoryItemRelatedData from "./InventoryItemRelatedData";
import InventoryItemUsageAlert from "./InventoryItemUsageAlert";
import UnsavedInventoryItemAlerts from "./UnsavedInventoryItemAlerts";
import { useInventoryItemDraft } from "./hooks/useInventoryItemDraft";
import { useInventoryItemDuplicate } from "./hooks/useInventoryItemDuplicate";
import { useInventoryItemKeyboardShortcuts } from "./hooks/useInventoryItemKeyboardShortcuts";
import { useInventoryItemLoader } from "./hooks/useInventoryItemLoader";
import { useInventoryItemRevert } from "./hooks/useInventoryItemRevert";
import { useInventoryItemSave } from "./hooks/useInventoryItemSave";
import { useUnsavedInventoryItemGuard } from "./hooks/useUnsavedInventoryItemGuard";
import { postDeleteInventoryItem } from "./inventory-item-api";

export default function InventoryItemPage() {
    const { inventoryItemCode: routeInventoryItemCode } = useParams();
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const draftState = useInventoryItemDraft();
    const { draft, setDraft, setField } = draftState;
    const guard = useUnsavedInventoryItemGuard(
        draftState.hasUnsavedChanges,
    );
    const loader = useInventoryItemLoader({
        routeInventoryItemCode,
        defaultName: searchParams.get("name") ?? "",
        defaultUnit: searchParams.get("unit") ?? "",
        replaceDraft: setDraft,
        markClean: draftState.markClean,
        disallowNavigation: guard.disallowNavigation,
    });
    const duplicate = useInventoryItemDuplicate({
        itemId: loader.itemId,
        hasUnsavedChanges: draftState.hasUnsavedChanges,
        navigate,
        setItemId: loader.setItemId,
        replaceDraft: setDraft,
        markUnsaved: draftState.markUnsaved,
        preserveDuplicateDraft: loader.preserveDuplicateDraft,
        allowNavigation: guard.allowNavigation,
    });
    const save = useInventoryItemSave({
        itemId: loader.itemId,
        draft,
        routeInventoryItemCode,
        isLoading: loader.isLoading,
        loadError: loader.error,
        isDuplicating: duplicate.isDuplicating,
        navigate,
        replaceDraft: setDraft,
        markClean: draftState.markClean,
        setItemId: loader.setItemId,
        clearDuplicateError: () => duplicate.setDuplicateError(null),
        allowNavigation: guard.allowNavigation,
        reloadAfterSave: loader.reloadAfterSave,
    });
    const revert = useInventoryItemRevert({
        routeInventoryItemCode,
        hasUnsavedChanges: draftState.hasUnsavedChanges,
        isDuplicating: duplicate.isDuplicating,
        clearSaveError: () => save.setSaveError(null),
        clearDuplicateError: () => duplicate.setDuplicateError(null),
        replaceDraft: setDraft,
        markClean: draftState.markClean,
        reload: loader.reload,
    });
    const deletion = useRecordDelete({
        recordCode: routeInventoryItemCode,
        recordId: loader.itemId,
        recordName: "Inventory item",
        searchPath: "/inventory-items/search",
        deleteRecord: postDeleteInventoryItem,
        disabled: loader.isLoading || Boolean(loader.error) ||
            save.isSaving || duplicate.isDuplicating,
        allowNavigation: guard.allowNavigation,
        navigate,
    });
    useInventoryItemKeyboardShortcuts(() => {
        if (!deletion.dialogOpen && !deletion.isDeleting) {
            void save.saveInventoryItem();
        }
    });

    return (
        <div className="max-w-5xl p-4">
            <InventoryItemErrors
                loadError={loader.error}
                saveError={save.saveError ?? duplicate.duplicateError}
                deleteError={deletion.error}
            />
            <InventoryItemMenu
                canSave={save.canSave && !deletion.isDeleting}
                canRevert={revert.canRevert && !deletion.isDeleting}
                canDuplicate={
                    loader.itemId != null &&
                    !loader.isLoading &&
                    !save.isSaving &&
                    !deletion.isDeleting
                }
                canDelete={deletion.canDelete}
                isSaving={save.isSaving}
                isDuplicating={duplicate.isDuplicating}
                onSave={() => {
                    void save.saveInventoryItem();
                }}
                onRevert={revert.requestRevert}
                onDuplicate={() => {
                    void duplicate.duplicate();
                }}
                onDelete={deletion.requestDelete}
            />
            <AlertDialog
                open={deletion.dialogOpen}
                onOpenChange={deletion.onDialogOpenChange}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            Delete inventory item {routeInventoryItemCode}?
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            This permanently deletes the saved inventory item.
                            {draftState.hasUnsavedChanges &&
                                " Your unsaved changes will also be lost."}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={deletion.isDeleting}>
                            Cancel
                        </AlertDialogCancel>
                        <Button
                            type="button"
                            variant="destructive"
                            disabled={!deletion.canDelete}
                            onClick={() => { void deletion.confirmDelete(); }}
                        >
                            {deletion.isDeleting ? "Deleting…" : "Delete inventory item"}
                        </Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            <InventoryItemUsageAlert
                inventoryItemCode={routeInventoryItemCode ?? draft.inventoryItemCode}
                goodsReceiptCount={save.goodsReceiptCountWarning}
                onOpenChange={(open) => {
                    if (!open) save.setGoodsReceiptCountWarning(null);
                }}
                onConfirm={() => {
                    void save.confirmSave();
                }}
            />
            <DuplicateIdentifierAlert
                open={save.duplicateCodeWarning}
                recordName="inventory item"
                identifierLabel="Inventory item code"
                identifier={draft.inventoryItemCode.trim()}
                onOpenChange={save.setDuplicateCodeWarning}
            />
            <UnsavedInventoryItemAlerts
                isNavigationBlocked={guard.blocker.state === "blocked"}
                isConfirmingRevert={revert.confirmingRevert}
                isConfirmingDuplicate={duplicate.confirmingDuplicate}
                onCancelNavigation={() => {
                    if (guard.blocker.state === "blocked") {
                        guard.blocker.reset();
                    }
                }}
                onDiscardAndNavigate={guard.discardAndNavigate}
                onConfirmingRevertChange={revert.setConfirmingRevert}
                onDiscardAndRevert={revert.performRevert}
                onConfirmingDuplicateChange={
                    duplicate.setConfirmingDuplicate
                }
                onDuplicateAnyway={() => {
                    void duplicate.performDuplicate();
                }}
            />
            <div className="max-w-lg">
                <InventoryItemDetails
                    {...draft}
                    onChange={(field, value) => setField(field, value)}
                />
            </div>
            <InventoryItemRelatedData
                itemId={loader.itemId}
                inventoryItemCode={draft.inventoryItemCode}
                name={draft.name}
                unit={draft.unit}
                hasUnsavedChanges={draftState.hasUnsavedChanges}
                onItemSelect={(code) => {
                    void navigate(
                        `/inventory-item/${encodeURIComponent(code)}`,
                    );
                }}
                onProductSelect={(code) => {
                    void navigate(`/product/${encodeURIComponent(code)}`);
                }}
                onGoodsReceiptSelect={(receiptNumber) => {
                    void navigate(
                        `/goods-receipt/${encodeURIComponent(receiptNumber)}`,
                    );
                }}
            />
        </div>
    );
}
