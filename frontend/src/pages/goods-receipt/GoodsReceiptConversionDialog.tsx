import { useEffect, useRef, useState } from 'react'
import { Copy, MinusIcon, Trash2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import DatePickerField from '@/components/DatePickerField'
import ErrorAlert from '@/components/ErrorAlert'
import { fetchGoodsReceiptSearch } from '@/components/goods-receipt-search/goods-receipt-search-api'
import GoodsReceiptPickerField from '@/components/goods-receipt-search/GoodsReceiptPickerField'
import InventoryItemPickerField from '@/components/inventory-item-search/InventoryItemPickerField'
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
    AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import {
    Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { NumberInput } from '@/components/ui/number-input'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import {
    Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table'
import { dateForInput, dateFromSearchValue } from '@/lib/dates'
import { numberOrNull } from '@/lib/numbers'
import { cn } from '@/lib/utils'
import { fetchGoodsReceipt } from './goods-receipt-api'
import type { GoodsReceiptConversion } from './hooks/useGoodsReceiptDraft'
import { fetchInventoryItem } from '../inventory-item/inventory-item-api'

type ConversionProduct = {
    productCode: string | null
    productName: string | null
    quantity: number | null
}

type Props = {
    source: 'Delivery note' | 'Invoice' | 'Inventory item'
    conversionDate?: Date | null
    items: readonly ConversionProduct[]
    open: boolean
    onMinimize: () => void
    onClose: () => void
    allowNavigation?: () => void
}

type ConversionRow = {
    id: number
    product: ConversionProduct
    quantity: string
    inventoryCode: string
    inventoryName: string
}

async function findMatchingReceipt(receiptDate: string, inventoryCode: string, signal: AbortSignal) {
    for (let page = 1; !signal.aborted; page++) {
        const result = await fetchGoodsReceiptSearch({
            receiptNumber: '',
            from: receiptDate,
            to: receiptDate,
            inventoryItemCode: inventoryCode,
            inventoryItemName: '',
            page: String(page),
            pageSize: inventoryCode ? '20' : '1',
            sortBy: 'receiptDate',
            sortDirection: 'desc',
        }, signal)
        if (!result) return
        if (!inventoryCode) return result.goodsReceipts[0]

        const match = result.goodsReceipts.find((receipt) =>
            receipt.receiptDate && receipt.items.some((item) =>
                item.productCode?.trim() === inventoryCode && (item.quantity ?? 0) < 0,
            ),
        )
        if (match || page >= result.totalPages) return match
    }
}

export default function GoodsReceiptConversionDialog({
    source, conversionDate, items, open, onMinimize, onClose, allowNavigation,
}: Props) {
    const navigate = useNavigate()
    const fromInventory = source === 'Inventory item'
    const receiptDate = !fromInventory && conversionDate ? dateForInput(conversionDate) : ''
    const [destination, setDestination] = useState('new')
    const [receiptNumber, setReceiptNumber] = useState('')
    const [existingReceiptDate, setExistingReceiptDate] = useState<Date>()
    const inventoryCode = fromInventory ? items[0]?.productCode?.trim() ?? '' : ''
    const lookupKey = inventoryCode || receiptDate
    const [receiptLookup, setReceiptLookup] = useState<{ key: string; message?: string } | null>(null)
    const [conversionRows, setConversionRows] = useState<ConversionRow[]>(() =>
        items.map((product, index) => ({
            id: index,
            product,
            quantity: String(product.quantity ?? ''),
            inventoryCode: fromInventory ? product.productCode ?? '' : '',
            inventoryName: fromInventory ? product.productName ?? '' : '',
        })),
    )
    const nextRowId = useRef(items.length)
    const [error, setError] = useState<string | null>(null)
    const [isPreparing, setIsPreparing] = useState(false)
    const request = useRef<AbortController | null>(null)
    useEffect(() => () => request.current?.abort(), [])

    const isLookingUpReceipt = Boolean(lookupKey && receiptLookup?.key !== lookupKey)
    useEffect(() => {
        if (!lookupKey) return
        const controller = new AbortController()
        void findMatchingReceipt(receiptDate, inventoryCode, controller.signal).then((receipt) => {
            if (controller.signal.aborted) return
            const number = receipt?.receiptNumber.trim() ?? ''
            setReceiptNumber(number)
            setExistingReceiptDate(dateFromSearchValue(receipt?.receiptDate?.slice(0, 10) ?? ''))
            setDestination(number ? 'existing' : 'new')
            setReceiptLookup({ key: lookupKey })
        }).catch(() => {
            if (!controller.signal.aborted) {
                setReceiptLookup({
                    key: lookupKey,
                    message: 'Could not check for a matching goods receipt. Choose a destination.',
                })
            }
        })
        return () => controller.abort()
    }, [receiptDate, inventoryCode, lookupKey])

    function updateRow(id: number, changes: Partial<Pick<ConversionRow, 'quantity' | 'inventoryCode' | 'inventoryName'>>) {
        setConversionRows((rows) => rows.map((row) => row.id === id ? { ...row, ...changes } : row))
    }

    function duplicateRow(id: number) {
        const copyId = nextRowId.current++
        setConversionRows((rows) => rows.flatMap((row) =>
            row.id === id ? [row, { ...row, id: copyId }] : [row],
        ))
    }

    async function convert() {
        if (!canConvert || request.current) return
        const existing = destination === 'existing'
        if (!fromInventory && !existing && !receiptDate) {
            setError(`Enter a date on the ${source.toLowerCase()} before converting it.`)
            return
        }

        const controller = new AbortController()
        request.current = controller
        setIsPreparing(true)
        setError(null)
        try {
            const [receipt, receiptItems] = await Promise.all([
                existing ? fetchGoodsReceipt(receiptNumber.trim(), controller.signal) : null,
                Promise.all(conversionRows.map(async ({ id, quantity, inventoryCode }) => {
                    const quantityValue = numberOrNull(quantity)
                    const item = await fetchInventoryItem(inventoryCode.trim(), controller.signal)
                    return {
                        id: -id - 1,
                        productCode: item.productCode,
                        productName: item.name,
                        unit: item.unit,
                        quantity: fromInventory || quantityValue == null ? quantityValue : -Math.abs(quantityValue),
                        photos: [],
                    }
                })),
            ])
            if (controller.signal.aborted) return

            const goodsReceiptConversion: GoodsReceiptConversion = {
                receiptNumber: receipt?.receiptNumber ?? null,
                receiptDate: receiptDate || null,
                items: receiptItems,
            }
            allowNavigation?.()
            navigate(receipt ? `/goods-receipt/${encodeURIComponent(receipt.receiptNumber)}` : '/goods-receipt', {
                state: { goodsReceiptConversion },
            })
        } catch (cause) {
            if (!controller.signal.aborted) {
                setError(cause instanceof Error ? cause.message : 'Preparing the goods receipt failed.')
            }
        } finally {
            if (!controller.signal.aborted) setIsPreparing(false)
            controller.abort()
            request.current = null
        }
    }

    const canConvert = !isLookingUpReceipt && conversionRows.length > 0 &&
        conversionRows.every(({ inventoryCode }) => inventoryCode.trim()) &&
        (destination === 'new' || Boolean(receiptNumber.trim()))

    return (
        <Dialog open={open} onOpenChange={(nextOpen, details) => {
            if (nextOpen || isPreparing) return
            if (details.reason === 'escape-key') onMinimize()
            else onClose()
        }}>
            <DialogContent
                keepMounted
                className={cn(
                    'max-h-[calc(100vh-2rem)] overflow-x-hidden overflow-y-auto',
                    fromInventory
                        ? 'sm:max-w-[min(52rem,calc(100%_-_2rem))]'
                        : 'sm:max-w-[min(90rem,calc(100%_-_2rem))]',
                )}
            >
                <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="absolute top-2 right-10"
                    aria-label="Minimize goods receipt conversion"
                    title="Minimize goods receipt conversion"
                    disabled={isPreparing}
                    onClick={onMinimize}
                >
                    <MinusIcon />
                </Button>
                <DialogHeader className="pr-14">
                    <DialogTitle>{fromInventory ? 'Add to goods receipt' : 'Convert to goods receipt'}</DialogTitle>
                    <DialogDescription>
                        {fromInventory ? 'Choose a receipt and enter the quantity received.'
                            : 'Choose a receipt and map each product to an inventory item.'}
                    </DialogDescription>
                </DialogHeader>
                {error && <ErrorAlert title={`${source} could not be converted`} description="" error={error} />}
                <fieldset
                    disabled={isPreparing}
                    className="min-w-0 space-y-4 [&>[data-slot=table-container]]:overflow-visible"
                >
                    {(isLookingUpReceipt || (receiptLookup?.key === lookupKey && receiptLookup.message)) && (
                        <p role="status" className="text-sm text-muted-foreground">
                            {isLookingUpReceipt ? 'Checking for a matching goods receipt…' : receiptLookup?.message}
                        </p>
                    )}
                    <RadioGroup
                        aria-label="Goods receipt destination"
                        disabled={isLookingUpReceipt}
                        value={destination}
                        onValueChange={setDestination}
                    >
                        <Field orientation="horizontal">
                            <RadioGroupItem id="goods-receipt-create" value="new" />
                            <FieldLabel htmlFor="goods-receipt-create">Create new goods receipt</FieldLabel>
                        </Field>
                        <Field orientation="horizontal">
                            <RadioGroupItem id="goods-receipt-append" value="existing" />
                            <FieldLabel htmlFor="goods-receipt-append">Add to existing</FieldLabel>
                        </Field>
                    </RadioGroup>
                    {destination === 'existing' && (
                        <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
                            <GoodsReceiptPickerField
                                id="conversion-receipt-number"
                                name="receiptNumber"
                                label="Goods receipt number"
                                goodsReceiptNumber={receiptNumber}
                                onGoodsReceiptNumberChange={(number) => {
                                    setReceiptNumber(number)
                                    setExistingReceiptDate(undefined)
                                }}
                                onGoodsReceiptSelect={({ receiptDate }) =>
                                    setExistingReceiptDate(dateFromSearchValue(receiptDate?.slice(0, 10) ?? ''))
                                }
                            />
                            <DatePickerField
                                id="conversion-receipt-date"
                                label="Receipt date"
                                name="receiptDate"
                                date={existingReceiptDate}
                                onSelect={setExistingReceiptDate}
                            />
                        </div>
                    )}
                    <Table className="table-fixed">
                        <TableHeader>
                            <TableRow>
                                {!fromInventory && (
                                    <>
                                        <TableHead className="w-16 whitespace-normal sm:w-28">Product code</TableHead>
                                        <TableHead className="whitespace-normal">Product</TableHead>
                                    </>
                                )}
                                <TableHead className="w-20 px-1 sm:w-28 sm:px-2">Quantity</TableHead>
                                <TableHead className="w-1/4 whitespace-normal sm:w-48">Inventory item</TableHead>
                                <TableHead className="whitespace-normal">Inventory item name</TableHead>
                                <TableHead className="w-20">
                                    <span className="sr-only">Actions</span>
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {conversionRows.length === 0 && (
                                <TableRow>
                                    <TableCell colSpan={fromInventory ? 4 : 6} className="h-24 text-center text-muted-foreground">
                                        {fromInventory ? 'No inventory items to add.' : 'No products to convert.'}
                                    </TableCell>
                                </TableRow>
                            )}
                            {conversionRows.map(({ id, product, quantity, inventoryCode, inventoryName }, index) => (
                                <TableRow key={id}>
                                    {!fromInventory && (
                                        <>
                                            <TableCell className="whitespace-normal [overflow-wrap:anywhere]">
                                                {product.productCode}
                                            </TableCell>
                                            <TableCell className="whitespace-normal [overflow-wrap:anywhere]">
                                                {product.productName}
                                            </TableCell>
                                        </>
                                    )}
                                    <TableCell className="px-1 sm:px-2">
                                        <NumberInput
                                            aria-label={`Quantity for ${product.productName || product.productCode || `product ${index + 1}`}`}
                                            className="px-2 text-right tabular-nums"
                                            step="any"
                                            value={quantity}
                                            onChange={(event) => updateRow(id, { quantity: event.target.value })}
                                        />
                                    </TableCell>
                                    <TableCell>
                                        <InventoryItemPickerField
                                            id={`conversion-inventory-item-${id}`}
                                            name={`inventoryItem-${id}`}
                                            label={`Inventory item for ${product.productName || product.productCode || `product ${index + 1}`}`}
                                            hideLabel
                                            minimizable
                                            inventoryItemCode={inventoryCode}
                                            onInventoryItemCodeChange={(code) => updateRow(id, { inventoryCode: code, inventoryName: '' })}
                                            onInventoryItemNameChange={(name) => updateRow(id, { inventoryName: name })}
                                        />
                                    </TableCell>
                                    <TableCell className="whitespace-normal [overflow-wrap:anywhere]">
                                        {inventoryName}
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex gap-1">
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon-xs"
                                                aria-label={`Duplicate ${product.productName || product.productCode || `product ${index + 1}`}`}
                                                onClick={() => duplicateRow(id)}
                                            >
                                                <Copy />
                                            </Button>
                                            <AlertDialog>
                                                <AlertDialogTrigger render={
                                                    <Button
                                                        type="button"
                                                        variant="ghost"
                                                        size="icon-xs"
                                                        aria-label={`Remove ${product.productName || product.productCode || `product ${index + 1}`}`}
                                                    />
                                                }>
                                                    <Trash2 />
                                                </AlertDialogTrigger>
                                                <AlertDialogContent>
                                                    <AlertDialogHeader>
                                                        <AlertDialogTitle>{fromInventory ? 'Remove inventory item?' : 'Remove product?'}</AlertDialogTitle>
                                                        <AlertDialogDescription>
                                                            Are you sure you want to remove {product.productName || product.productCode || 'this product'} from this conversion?
                                                        </AlertDialogDescription>
                                                    </AlertDialogHeader>
                                                    <AlertDialogFooter>
                                                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                        <AlertDialogAction
                                                            variant="destructive"
                                                            onClick={() => setConversionRows((rows) => rows.filter((row) => row.id !== id))}
                                                        >
                                                            Remove
                                                        </AlertDialogAction>
                                                    </AlertDialogFooter>
                                                </AlertDialogContent>
                                            </AlertDialog>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </fieldset>
                <DialogFooter>
                    <Button type="button" variant="outline" disabled={isPreparing} onClick={onClose}>Cancel</Button>
                    <Button type="button" disabled={!canConvert || isPreparing} onClick={() => { void convert() }}>
                        {isPreparing ? 'Preparing…' : fromInventory ? 'Add' : 'Convert'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
