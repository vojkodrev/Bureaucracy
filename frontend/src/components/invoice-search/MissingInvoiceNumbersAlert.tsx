import WarningAlert from '@/components/WarningAlert'
import type { Invoice } from '@/lib/invoice-types'

function MissingInvoiceNumbersAlert({ invoices }: { invoices: Invoice[] }) {
    const numbers = invoices
        .map(({ invoiceNumber }) => invoiceNumber.trim())
        .filter((invoiceNumber) => /^\d+$/.test(invoiceNumber))
        .map(Number)
        .filter(Number.isSafeInteger)
        .sort((a, b) => a - b)

    const gaps: string[] = []
    for (let index = 1; index < numbers.length; index++) {
        const first = numbers[index - 1] + 1
        const last = numbers[index] - 1
        if (first > last) continue

        const start = String(first).padStart(5, '0')
        const end = String(last).padStart(5, '0')
        gaps.push(first === last ? start : `${start}–${end}`)
    }

    if (gaps.length === 0) return null

    return (
        <div className="mb-6 max-w-4xl">
            <WarningAlert
                title="Missing invoice numbers"
                description="Gaps in the returned search results."
                warning={gaps.join(', ')}
            />
        </div>
    )
}

export default MissingInvoiceNumbersAlert
