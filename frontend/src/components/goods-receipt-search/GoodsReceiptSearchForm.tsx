import { useState } from 'react'
import type { SubmitEvent } from 'react'
import DatePickerField from '@/components/DatePickerField'
import InventoryItemPickerField from '@/components/inventory-item-search/InventoryItemPickerField'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter } from '@/components/ui/card'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { dateFromSearchValue } from '@/lib/dates'
import type { GoodsReceiptSearchCriteria } from './types'

type Props = {
    search: GoodsReceiptSearchCriteria
    isLoading: boolean
    onSubmit: (search: GoodsReceiptSearchCriteria) => void
    onReset: () => void
}

export default function GoodsReceiptSearchForm({ search, isLoading, onSubmit, onReset }: Props) {
    const [dateFrom, setDateFrom] = useState(() => dateFromSearchValue(search.from))
    const [dateTo, setDateTo] = useState(() => dateFromSearchValue(search.to))
    const [inventoryItemCode, setInventoryItemCode] = useState(search.inventoryItemCode)
    const [inventoryItemName, setInventoryItemName] = useState(search.inventoryItemName)

    function submit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault()
        if (isLoading) return
        const form = new FormData(event.currentTarget)
        onSubmit({
            ...search,
            receiptNumber: String(form.get('receiptNumber') ?? '').trim(),
            from: String(form.get('from') ?? ''),
            to: String(form.get('to') ?? ''),
            inventoryItemCode: String(form.get('inventoryItemCode') ?? '').trim(),
            inventoryItemName: String(form.get('inventoryItemName') ?? '').trim(),
            page: '1',
        })
    }

    return (
        <form className="max-w-2xl" onSubmit={submit} onReset={onReset}>
            <Card>
                <CardContent>
                    <FieldGroup>
                        <div className="grid max-w-2xl gap-6">
                            <div className="grid gap-6 sm:grid-cols-2">
                                <Field>
                                    <FieldLabel htmlFor="goods-receipt-search-number">Goods receipt number</FieldLabel>
                                    <Input
                                        id="goods-receipt-search-number"
                                        type="search"
                                        name="receiptNumber"
                                        defaultValue={search.receiptNumber}
                                        autoComplete="off"
                                    />
                                </Field>
                            </div>
                            <div className="grid gap-6 sm:grid-cols-2">
                                <DatePickerField
                                    id="goods-receipt-date-from"
                                    label="Goods receipt date from"
                                    name="from"
                                    date={dateFrom}
                                    onSelect={setDateFrom}
                                />
                                <DatePickerField
                                    id="goods-receipt-date-to"
                                    label="Goods receipt date to"
                                    name="to"
                                    date={dateTo}
                                    onSelect={setDateTo}
                                />
                            </div>
                            <div className="grid gap-6 sm:grid-cols-2">
                                <InventoryItemPickerField
                                    id="product-code"
                                    label="Inventory item code"
                                    name="inventoryItemCode"
                                    inventoryItemCode={inventoryItemCode}
                                    onInventoryItemCodeChange={setInventoryItemCode}
                                    onInventoryItemNameChange={setInventoryItemName}
                                />
                                <Field>
                                    <FieldLabel htmlFor="product-name">
                                        Inventory item name
                                    </FieldLabel>
                                    <Input
                                        id="product-name"
                                        type="search"
                                        name="inventoryItemName"
                                        value={inventoryItemName}
                                        autoComplete="off"
                                        onChange={(event) => setInventoryItemName(event.target.value)}
                                    />
                                </Field>
                            </div>
                        </div>
                    </FieldGroup>
                </CardContent>
                <CardFooter className="gap-2">
                    <Button type="submit" disabled={isLoading}>Search</Button>
                    <Button type="reset" variant="outline">Clear</Button>
                </CardFooter>
            </Card>
        </form>
    )
}
