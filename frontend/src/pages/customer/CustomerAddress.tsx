import CountryComboboxField from '@/components/CountryComboboxField'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import type { CustomerFieldsProps } from './customer-draft'

export default function CustomerAddress({ draft, setField }: CustomerFieldsProps) {
    return (
        <Card>
            <CardHeader><CardTitle>Address</CardTitle></CardHeader>
            <CardContent>
                <FieldGroup>
                    <Field>
                        <FieldLabel htmlFor="customer-address">Address</FieldLabel>
                        <Input id="customer-address" maxLength={32} value={draft.address}
                            onChange={(event) => setField('address', event.target.value)} />
                    </Field>
                    <div className="grid grid-cols-2 gap-4">
                        <Field>
                            <FieldLabel htmlFor="customer-postal-code">Postal code</FieldLabel>
                            <Input id="customer-postal-code" maxLength={10} value={draft.postalCode}
                                onChange={(event) => setField('postalCode', event.target.value)} />
                        </Field>
                        <Field>
                            <FieldLabel htmlFor="customer-city">City</FieldLabel>
                            <Input id="customer-city" maxLength={50} value={draft.city}
                                onChange={(event) => setField('city', event.target.value)} />
                        </Field>
                    </div>
                    <CountryComboboxField id="customer-country" label="Country" value={draft.country}
                        onChange={(value) => setField('country', value)} />
                </FieldGroup>
            </CardContent>
        </Card>
    )
}
