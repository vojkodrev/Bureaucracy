import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { NumberInput } from '@/components/ui/number-input'
import type { CustomerFieldsProps } from './customer-draft'

export default function CustomerDetails({ draft, setField }: CustomerFieldsProps) {
    return (
        <Card>
            <CardHeader><CardTitle>Customer details</CardTitle></CardHeader>
            <CardContent>
                <FieldGroup>
                    <Field>
                        <FieldLabel htmlFor="customer-code">Customer ID</FieldLabel>
                        <Input id="customer-code" maxLength={10} required value={draft.customerId}
                            onChange={(event) => setField('customerId', event.target.value)} />
                    </Field>
                    <Field>
                        <FieldLabel htmlFor="customer-name">Name</FieldLabel>
                        <Input id="customer-name" maxLength={52} required value={draft.name}
                            onChange={(event) => setField('name', event.target.value)} />
                    </Field>
                    <div className="grid grid-cols-2 gap-4">
                        <Field>
                            <FieldLabel htmlFor="customer-tax-number">VAT number</FieldLabel>
                            <Input id="customer-tax-number" value={draft.taxNumber}
                                onChange={(event) => setField('taxNumber', event.target.value)} />
                        </Field>
                        <Field>
                            <FieldLabel htmlFor="customer-registration-number">Registration number</FieldLabel>
                            <Input id="customer-registration-number" maxLength={10} value={draft.registrationNumber}
                                onChange={(event) => setField('registrationNumber', event.target.value)} />
                        </Field>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <Field>
                            <FieldLabel htmlFor="customer-payment-term">Payment term (days)</FieldLabel>
                            <NumberInput id="customer-payment-term" min="0" max="32767" step="1" value={draft.paymentTerm}
                                onChange={(event) => setField('paymentTerm', event.target.value)} />
                        </Field>
                        <Field>
                            <FieldLabel htmlFor="customer-discount">Discount (%)</FieldLabel>
                            <NumberInput id="customer-discount" min="0" max="100" step="0.01" value={draft.discount}
                                onChange={(event) => setField('discount', event.target.value)} />
                        </Field>
                    </div>
                </FieldGroup>
            </CardContent>
        </Card>
    )
}
