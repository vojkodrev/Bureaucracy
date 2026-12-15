import { useMemo } from 'react'
import { format } from 'date-fns'
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table'
import { formatCurrency } from '@/lib/formatters'
import type { Invoice } from '@/lib/invoice-types'
import type { PaymentStatus } from './types'
import { currencyCents } from '@/lib/numbers'

type InvoiceSearchSummaryProps = {
    invoices: Invoice[]
    paymentStatus: PaymentStatus
}

function InvoiceSearchSummary({ invoices, paymentStatus }: InvoiceSearchSummaryProps) {
    const summary = useMemo(() => {
        const today = format(new Date(), 'yyyy-MM-dd')
        let total = 0
        let unpaid = 0
        let pastDue = 0
        let paid = 0

        for (const invoice of invoices) {
            const amount = invoice.amount ?? 0
            const amountAfterCredits = Math.max(0, currencyCents(amount + (invoice.creditedAmount ?? 0)))
            const paidAmount = Math.min(amountAfterCredits, Math.max(0, currencyCents(invoice.paidAmount ?? 0)))
            const outstanding = amountAfterCredits - paidAmount
            const effectiveDueDate = invoice.dueDate ?? invoice.issueDate

            total += currencyCents(amount)
            unpaid += outstanding
            paid += paidAmount
            if (effectiveDueDate && effectiveDueDate.slice(0, 10) < today) {
                pastDue += outstanding
            }
        }

        return {
            total: total / 100,
            unpaid: unpaid / 100,
            pastDue: pastDue / 100,
            paid: paid / 100,
        }
    }, [invoices])

    const allRows = [
        ['Total amount', summary.total],
        ['Unpaid', summary.unpaid],
        ['Past due', summary.pastDue],
        ['Paid', summary.paid],
    ] as const
    const rows = paymentStatus === 'paid'
        ? allRows.slice(3, 4)
        : paymentStatus === 'overdue'
            ? [['Total overdue', summary.pastDue] as const]
            : allRows

    return (
        <div className="mt-8 max-w-sm">
            <h2 className="mb-2 text-sm font-medium">Summary</h2>
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead className="text-right">Value</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {rows.map(([label, amount]) => (
                        <TableRow key={label}>
                            <TableCell>{label}</TableCell>
                            <TableCell className="text-right font-medium">
                                {formatCurrency(amount)}
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </div>
    )
}

export default InvoiceSearchSummary
