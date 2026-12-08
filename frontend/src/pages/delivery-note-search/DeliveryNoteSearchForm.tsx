import { useState } from 'react'
import type { SubmitEvent } from 'react'
import CustomerPickerField from '@/components/customer-search/CustomerPickerField'
import DatePickerField from '@/components/DatePickerField'
import ProductPickerField from '@/components/product-search/ProductPickerField'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter } from '@/components/ui/card'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { dateFromSearchValue } from '@/lib/dates'
import type { DeliveryNoteSearchCriteria } from './types'

type Props = {
    search: DeliveryNoteSearchCriteria
    isLoading: boolean
    onSubmit: (search: DeliveryNoteSearchCriteria) => void
    onReset: () => void
}

export default function DeliveryNoteSearchForm({
    search,
    isLoading,
    onSubmit,
    onReset,
}: Props) {
    const [customerId, setCustomerId] = useState(search.customerId)
    const [customerName, setCustomerName] = useState(search.customerName)
    const [productCode, setProductCode] = useState(search.productCode)
    const [productName, setProductName] = useState(search.productName)
    const [from, setFrom] = useState(() => dateFromSearchValue(search.from))
    const [to, setTo] = useState(() => dateFromSearchValue(search.to))

    function submit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault()
        if (isLoading) return
        const data = new FormData(event.currentTarget)
        onSubmit({
            ...search,
            deliveryNoteNumber: String(
                data.get('deliveryNoteNumber') ?? '',
            ).trim(),
            deliveryNoteNumberFrom: String(
                data.get('deliveryNoteNumberFrom') ?? '',
            ).trim(),
            deliveryNoteNumberTo: String(
                data.get('deliveryNoteNumberTo') ?? '',
            ).trim(),
            customerId: String(data.get('customerId') ?? '').trim(),
            customerName: String(data.get('customerName') ?? '').trim(),
            productCode: String(data.get('productCode') ?? '').trim(),
            productName: String(data.get('productName') ?? '').trim(),
            from: String(data.get('from') ?? ''),
            to: String(data.get('to') ?? ''),
            page: '1',
        })
    }

    return (
        <form className="max-w-6xl" onSubmit={submit} onReset={onReset}>
            <Card>
                <CardContent>
                    <FieldGroup>
                        <div className="grid gap-6 sm:grid-cols-2">
                            <FieldGroup className="sm:contents">
                                <Field className="sm:col-start-1 sm:row-start-1">
                                    <FieldLabel htmlFor="delivery-note-number">
                                        Delivery note number
                                    </FieldLabel>
                                    <Input
                                        id="delivery-note-number"
                                        type="search"
                                        name="deliveryNoteNumber"
                                        defaultValue={search.deliveryNoteNumber}
                                        autoComplete="off"
                                    />
                                </Field>
                                <div className="grid gap-6 sm:col-start-2 sm:row-start-1 sm:grid-cols-2">
                                    <Field>
                                        <FieldLabel htmlFor="delivery-note-number-from">
                                            Delivery note number from
                                        </FieldLabel>
                                        <Input
                                            id="delivery-note-number-from"
                                            name="deliveryNoteNumberFrom"
                                            defaultValue={search.deliveryNoteNumberFrom}
                                            inputMode="numeric"
                                            pattern="[0-9]{1,5}"
                                            maxLength={5}
                                            placeholder="00850"
                                            autoComplete="off"
                                        />
                                    </Field>
                                    <Field>
                                        <FieldLabel htmlFor="delivery-note-number-to">
                                            Delivery note number to
                                        </FieldLabel>
                                        <Input
                                            id="delivery-note-number-to"
                                            name="deliveryNoteNumberTo"
                                            defaultValue={search.deliveryNoteNumberTo}
                                            inputMode="numeric"
                                            pattern="[0-9]{1,5}"
                                            maxLength={5}
                                            placeholder="00850"
                                            autoComplete="off"
                                        />
                                    </Field>
                                </div>
                                <div className="grid gap-6 sm:col-start-1 sm:row-start-2 sm:grid-cols-2">
                                    <DatePickerField
                                        id="delivery-note-date-from"
                                        label="Issue date from"
                                        name="from"
                                        date={from}
                                        onSelect={setFrom}
                                    />
                                    <DatePickerField
                                        id="delivery-note-date-to"
                                        label="Issue date to"
                                        name="to"
                                        date={to}
                                        onSelect={setTo}
                                    />
                                </div>
                            </FieldGroup>
                            <FieldGroup className="sm:contents">
                                <div className="grid gap-6 sm:col-start-2 sm:row-start-2 sm:grid-cols-2">
                                    <CustomerPickerField
                                        id="delivery-note-customer-id"
                                        label="Customer ID"
                                        name="customerId"
                                        customerId={customerId}
                                        onCustomerIdChange={setCustomerId}
                                        onCustomerNameChange={setCustomerName}
                                    />
                                    <Field>
                                        <FieldLabel htmlFor="delivery-note-customer-name">
                                            Customer name
                                        </FieldLabel>
                                        <Input
                                            id="delivery-note-customer-name"
                                            type="search"
                                            name="customerName"
                                            value={customerName}
                                            autoComplete="off"
                                            onChange={(event) => {
                                                setCustomerName(event.target.value)
                                            }}
                                        />
                                    </Field>
                                </div>
                                <div className="grid gap-6 sm:col-start-2 sm:row-start-3 sm:grid-cols-2">
                                    <ProductPickerField
                                        id="delivery-note-product-code"
                                        label="Product code"
                                        name="productCode"
                                        productCode={productCode}
                                        onProductCodeChange={setProductCode}
                                        onProductNameChange={setProductName}
                                    />
                                    <Field>
                                        <FieldLabel htmlFor="delivery-note-product-name">
                                            Product name
                                        </FieldLabel>
                                        <Input
                                            id="delivery-note-product-name"
                                            type="search"
                                            name="productName"
                                            value={productName}
                                            autoComplete="off"
                                            onChange={(event) => {
                                                setProductName(event.target.value)
                                            }}
                                        />
                                    </Field>
                                </div>
                            </FieldGroup>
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
