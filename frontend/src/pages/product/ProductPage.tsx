import { useNavigate, useParams } from 'react-router-dom'
import DuplicateIdentifierAlert from '@/components/DuplicateIdentifierAlert'
import {
    AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
    AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { useRecordDelete } from '@/hooks/useRecordDelete'
import { isStorageOnlyUser } from '@/lib/auth'
import ProductDetails from './ProductDetails'
import ProductErrors from './ProductErrors'
import ProductMenu from './ProductMenu'
import ProductPricing from './ProductPricing'
import ProductRelatedData from './ProductRelatedData'
import ProductUsageAlert from './ProductUsageAlert'
import UnsavedProductAlerts from './UnsavedProductAlerts'
import { useProductDraft } from './hooks/useProductDraft'
import { useProductDuplicate } from './hooks/useProductDuplicate'
import { useProductKeyboardShortcuts } from './hooks/useProductKeyboardShortcuts'
import { useProductLoader } from './hooks/useProductLoader'
import { useProductRevert } from './hooks/useProductRevert'
import { useProductSave } from './hooks/useProductSave'
import { useUnsavedProductGuard } from './hooks/useUnsavedProductGuard'
import { postDeleteProduct } from './product-api'

function ProductPage() {
    const { productCode: routeProductCode } = useParams()
    const navigate = useNavigate()
    const draftState = useProductDraft()
    const storageOnly = isStorageOnlyUser()
    const { draft, setDraft, setField } = draftState
    const guard = useUnsavedProductGuard(draftState.hasUnsavedChanges)
    const loader = useProductLoader({
        routeProductCode, replaceDraft: setDraft, markClean: draftState.markClean,
        disallowNavigation: guard.disallowNavigation,
    })
    const duplicate = useProductDuplicate({
        productId: loader.productId, hasUnsavedChanges: draftState.hasUnsavedChanges,
        navigate, setProductId: loader.setProductId, replaceDraft: setDraft,
        markUnsaved: draftState.markUnsaved, preserveDuplicateDraft: loader.preserveDuplicateDraft,
        allowNavigation: guard.allowNavigation,
    })
    const save = useProductSave({
        productId: loader.productId, draft, grossPrice: draftState.grossPrice,
        routeProductCode, isLoading: loader.isLoading, loadError: loader.error,
        isDuplicating: duplicate.isDuplicating, navigate, replaceDraft: setDraft,
        markClean: draftState.markClean, setProductId: loader.setProductId,
        clearDuplicateError: () => duplicate.setDuplicateError(null),
        allowNavigation: guard.allowNavigation, reloadAfterSave: loader.reloadAfterSave,
    })
    const revert = useProductRevert({
        routeProductCode, hasUnsavedChanges: draftState.hasUnsavedChanges,
        isDuplicating: duplicate.isDuplicating, clearSaveError: () => save.setSaveError(null),
        clearDuplicateError: () => duplicate.setDuplicateError(null),
        replaceDraft: setDraft, markClean: draftState.markClean, reload: loader.reload,
    })
    const deletion = useRecordDelete({
        recordCode: routeProductCode, recordId: loader.productId,
        recordName: 'Product', searchPath: '/products/search', deleteRecord: postDeleteProduct,
        disabled: storageOnly || loader.isLoading || Boolean(loader.error) || save.isSaving || duplicate.isDuplicating,
        allowNavigation: guard.allowNavigation, navigate,
    })
    useProductKeyboardShortcuts(() => {
        if (!storageOnly && !deletion.dialogOpen && !deletion.isDeleting) void save.requestSave()
    })

    return (
        <div className="max-w-5xl p-4">
            <ProductErrors loadError={loader.error}
                saveError={save.saveError ?? duplicate.duplicateError} deleteError={deletion.error} />
            <ProductMenu
                readOnly={storageOnly}
                canSave={save.canSave && !deletion.isDeleting}
                canRevert={revert.canRevert && !deletion.isDeleting}
                canDuplicate={loader.productId != null && !loader.isLoading && !save.isSaving && !deletion.isDeleting}
                canDelete={deletion.canDelete}
                isSaving={save.isSaving}
                isDuplicating={duplicate.isDuplicating}
                onSave={() => { void save.requestSave() }}
                onRevert={revert.requestRevert}
                onDuplicate={() => { void duplicate.duplicate() }}
                onDelete={deletion.requestDelete}
                canCreateInventoryItem={loader.productId != null && !loader.isLoading}
                onCreateInventoryItem={() => {
                    const params = new URLSearchParams({
                        name: draft.name,
                        unit: draft.unit,
                    })
                    void navigate(`/inventory-item?${params.toString()}`)
                }}
            />
            <AlertDialog open={deletion.dialogOpen} onOpenChange={deletion.onDialogOpenChange}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Delete product {routeProductCode}?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This permanently deletes the saved product.
                            {draftState.hasUnsavedChanges && ' Your unsaved changes will also be lost.'}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={deletion.isDeleting}>Cancel</AlertDialogCancel>
                        <Button type="button" variant="destructive" disabled={!deletion.canDelete}
                            onClick={() => { void deletion.confirmDelete() }}>
                            {deletion.isDeleting ? 'Deleting…' : 'Delete product'}
                        </Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            <ProductUsageAlert
                productCode={routeProductCode ?? draft.productCode}
                invoiceCount={save.invoiceCountWarning}
                onOpenChange={(open) => { if (!open) save.setInvoiceCountWarning(null) }}
                onConfirm={() => { void save.confirmSave() }}
            />
            <DuplicateIdentifierAlert open={save.duplicateCodeWarning}
                recordName="product" identifierLabel="Product code"
                identifier={draft.productCode.trim()}
                onOpenChange={save.setDuplicateCodeWarning} />
            <UnsavedProductAlerts
                isNavigationBlocked={guard.blocker.state === 'blocked'}
                isConfirmingRevert={revert.confirmingRevert}
                isConfirmingDuplicate={duplicate.confirmingDuplicate}
                onCancelNavigation={() => {
                    if (guard.blocker.state === 'blocked') guard.blocker.reset()
                }}
                onDiscardAndNavigate={guard.discardAndNavigate}
                onConfirmingRevertChange={revert.setConfirmingRevert}
                onDiscardAndRevert={revert.performRevert}
                onConfirmingDuplicateChange={duplicate.setConfirmingDuplicate}
                onDuplicateAnyway={() => { void duplicate.performDuplicate() }}
            />
            <div className="grid items-start gap-6 lg:grid-cols-2">
                <ProductDetails productCode={draft.productCode} name={draft.name} unit={draft.unit}
                    onProductCodeChange={(value) => setField('productCode', value)}
                    onNameChange={(value) => setField('name', value)}
                    onUnitChange={(value) => setField('unit', value)} />
                {!storageOnly && <ProductPricing netPrice={draft.netPrice} grossPrice={draftState.grossPrice}
                    taxRate={draft.taxRate} taxCode={draft.taxCode}
                    onNetPriceChange={(value) => setField('netPrice', value)}
                    onTaxChange={(code, rate) => setDraft((current) => ({
                        ...current,
                        taxCode: code,
                        taxRate: rate == null ? '' : String(rate),
                    }))} />}
            </div>
            <ProductRelatedData
                productId={loader.productId}
                productCode={draft.productCode}
                productName={draft.name}
                hasUnsavedChanges={draftState.hasUnsavedChanges}
                onProductSelect={(productCode) => {
                    void navigate(`/product/${encodeURIComponent(productCode)}`)
                }}
                onInvoiceSelect={(invoiceNumber) => {
                    void navigate(`/invoice/${encodeURIComponent(invoiceNumber)}`)
                }}
            />
        </div>
    )
}

export default ProductPage
