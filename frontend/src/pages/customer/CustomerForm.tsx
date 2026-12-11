import CustomerAddress from './CustomerAddress'
import CustomerBank from './CustomerBank'
import CustomerContact from './CustomerContact'
import CustomerDetails from './CustomerDetails'
import type { CustomerFieldsProps } from './customer-draft'

export default function CustomerForm({ draft, setField }: CustomerFieldsProps) {
    return (
        <div className="grid items-start gap-6 lg:grid-cols-2">
            <div className="space-y-6">
                <CustomerDetails draft={draft} setField={setField} />
                <CustomerContact draft={draft} setField={setField} />
            </div>
            <div className="space-y-6">
                <CustomerAddress draft={draft} setField={setField} />
                <CustomerBank draft={draft} setField={setField} />
            </div>
        </div>
    )
}
