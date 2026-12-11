import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import type { CustomerFieldsProps } from './customer-draft'

export default function CustomerContact({ draft, setField }: CustomerFieldsProps) {
    return (
        <Card>
            <CardHeader><CardTitle>Contact</CardTitle></CardHeader>
            <CardContent>
                <FieldGroup>
                    <Field>
                        <FieldLabel htmlFor="customer-contact">Contact</FieldLabel>
                        <Input id="customer-contact" maxLength={60} value={draft.contact}
                            onChange={(event) => setField('contact', event.target.value)} />
                    </Field>
                    <Field>
                        <FieldLabel htmlFor="customer-email">Email</FieldLabel>
                        <Input id="customer-email" type="email" maxLength={50} value={draft.email}
                            onChange={(event) => setField('email', event.target.value)} />
                    </Field>
                    <Field>
                        <FieldLabel htmlFor="customer-phone">Phone</FieldLabel>
                        <Input id="customer-phone" maxLength={60} value={draft.phone}
                            onChange={(event) => setField('phone', event.target.value)} />
                    </Field>
                </FieldGroup>
            </CardContent>
        </Card>
    )
}
