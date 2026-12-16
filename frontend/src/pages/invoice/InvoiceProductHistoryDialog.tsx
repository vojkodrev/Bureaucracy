import { useEffect, useState } from 'react'
import ErrorAlert from '@/components/ErrorAlert'
import { Button } from '@/components/ui/button'
import {
    Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList,
} from '@/components/ui/combobox'
import {
    Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import {
    Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table'
import { getSelectedBusinessYear } from '@/lib/business-year'
import { fetchBusinessYearCodes } from '@/lib/business-year-api'
import { formatCurrency } from '@/lib/formatters'
import type { InvoiceItem } from '@/lib/invoice-types'
import { fetchCustomerInvoiceProducts } from './invoice-api'

type Props = {
    customerId: string
    onAdd: (items: InvoiceItem[]) => void
    onClose: () => void
}

type YearOption = { code: string; label: string }
type HistoryRow = { key: string; year: string; item: InvoiceItem }
type HistoryResult = { year: string; items: InvoiceItem[]; error?: string }

export default function InvoiceProductHistoryDialog({ customerId, onAdd, onClose }: Props) {
    const [businessYear, setBusinessYear] = useState(getSelectedBusinessYear)
    const [years, setYears] = useState<YearOption[]>([])
    const [yearsError, setYearsError] = useState('')
    const [historyResult, setHistoryResult] = useState<HistoryResult | null>(null)
    const [selected, setSelected] = useState<HistoryRow[]>([])

    useEffect(() => {
        const controller = new AbortController()
        void fetchBusinessYearCodes(controller.signal).then((entries) => {
            if (controller.signal.aborted) return
            setYears(entries.flatMap(({ code, year }) => code
                ? [{ code, label: year == null ? code : `${year} (${code})` }]
                : [],
            ))
        }).catch((error: unknown) => {
            if (controller.signal.aborted) return
            setYearsError(error instanceof Error ? error.message : 'Loading business years failed.')
        })
        return () => controller.abort()
    }, [])

    useEffect(() => {
        const controller = new AbortController()
        void fetchCustomerInvoiceProducts(businessYear, customerId, controller.signal).then((items) => {
            if (!controller.signal.aborted) setHistoryResult({ year: businessYear, items })
        }).catch((error: unknown) => {
            if (controller.signal.aborted) return
            setHistoryResult({
                year: businessYear,
                items: [],
                error: error instanceof Error ? error.message : 'Loading invoice products failed.',
            })
        })
        return () => controller.abort()
    }, [businessYear, customerId])

    const history = historyResult?.year === businessYear ? historyResult : null
    const yearOption = years.find(({ code }) => code === businessYear) ?? { code: businessYear, label: businessYear }
    const available = (history?.items ?? []).map((item) => ({
        key: `${businessYear}:${item.id}`,
        year: businessYear,
        item,
    }))
    const selectedKeys = new Set(selected.map(({ key }) => key))

    function selectYear(option: YearOption | null) {
        if (!option || option.code === businessYear) return
        setHistoryResult(null)
        setBusinessYear(option.code)
    }

    return (
        <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
            <DialogContent className="sm:max-w-4xl">
                <DialogHeader>
                    <DialogTitle>Add from invoice history</DialogTitle>
                    <DialogDescription>Choose products from this customer’s invoices.</DialogDescription>
                </DialogHeader>
                <Field className="max-w-56">
                    <FieldLabel htmlFor="invoice-history-year">Business year</FieldLabel>
                    <Combobox
                        items={years}
                        value={yearOption}
                        onValueChange={selectYear}
                        itemToStringLabel={(option) => option.label}
                        itemToStringValue={(option) => option.code}
                        isItemEqualToValue={(option, value) => option.code === value.code}
                        disabled={!years.length}
                    >
                        <ComboboxInput id="invoice-history-year" disabled={!years.length} />
                        <ComboboxContent>
                            <ComboboxEmpty>No business years found</ComboboxEmpty>
                            <ComboboxList>
                                {(option: YearOption) => (
                                    <ComboboxItem key={option.code} value={option}>{option.label}</ComboboxItem>
                                )}
                            </ComboboxList>
                        </ComboboxContent>
                    </Combobox>
                </Field>
                {yearsError && <ErrorAlert title="Business years could not be loaded" description="" error={yearsError} />}
                {history?.error && (
                    <ErrorAlert title="Invoice products could not be loaded" description="" error={history.error} />
                )}
                <HistoryTable
                    title="Customer’s invoice products"
                    rows={available}
                    emptyMessage={!history ? 'Loading products…' : history.error ? 'Products unavailable.' : 'No products found for this year.'}
                    years={years}
                    action={(row) => (
                        <Button type="button" size="xs" variant="outline" disabled={selectedKeys.has(row.key)}
                            aria-label={`${selectedKeys.has(row.key) ? 'Added' : 'Add'} ${row.item.productCode}`}
                            onClick={() => setSelected((rows) => rows.some(({ key }) => key === row.key) ? rows : [...rows, row])}>
                            {selectedKeys.has(row.key) ? 'Added' : 'Add'}
                        </Button>
                    )}
                />
                <HistoryTable
                    title="Products to add"
                    rows={selected}
                    emptyMessage="No products selected."
                    years={years}
                    action={(row) => (
                        <Button type="button" size="xs" variant="outline"
                            aria-label={`Remove ${row.item.productCode}`}
                            onClick={() => setSelected((rows) => rows.filter(({ key }) => key !== row.key))}>
                            Remove
                        </Button>
                    )}
                />
                <DialogFooter>
                    <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
                    <Button type="button" disabled={!selected.length} onClick={() => {
                        onAdd(selected.map(({ item }) => item))
                        onClose()
                    }}>Add to invoice</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}

function HistoryTable({ title, rows, emptyMessage, years, action }: {
    title: string
    rows: HistoryRow[]
    emptyMessage: string
    years: YearOption[]
    action: (row: HistoryRow) => React.ReactNode
}) {
    return (
        <section className="min-w-0 space-y-2">
            <h3 className="font-medium">{title}</h3>
            <div className="max-h-60 overflow-auto rounded-lg border [&>[data-slot=table-container]]:overflow-visible">
                <Table aria-label={title}>
                    <TableHeader className="sticky top-0 z-10 bg-popover">
                        <TableRow>
                            <TableHead>Product code</TableHead>
                            <TableHead className="w-full">Product name</TableHead>
                            <TableHead>Year</TableHead>
                            <TableHead className="text-right">Unit price</TableHead>
                            <TableHead className="text-right">Quantity</TableHead>
                            <TableHead className="text-right">Discount</TableHead>
                            <TableHead><span className="sr-only">Actions</span></TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {!rows.length && (
                            <TableRow>
                                <TableCell colSpan={7} className="h-16 text-center text-muted-foreground">
                                    <span role="status">{emptyMessage}</span>
                                </TableCell>
                            </TableRow>
                        )}
                        {rows.map((row) => (
                            <TableRow key={row.key}>
                                <TableCell>{row.item.productCode}</TableCell>
                                <TableCell className="whitespace-normal">{row.item.productName ?? '—'}</TableCell>
                                <TableCell>{years.find(({ code }) => code === row.year)?.label ?? row.year}</TableCell>
                                <TableCell className="text-right">{row.item.unitPrice == null ? '—' : formatCurrency(row.item.unitPrice)}</TableCell>
                                <TableCell className="text-right">{row.item.quantity ?? '—'}</TableCell>
                                <TableCell className="text-right">{row.item.discount == null ? '—' : `${row.item.discount}%`}</TableCell>
                                <TableCell className="text-right">{action(row)}</TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </div>
        </section>
    )
}
