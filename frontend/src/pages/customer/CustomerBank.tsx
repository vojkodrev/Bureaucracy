import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import type { CustomerFieldsProps } from './customer-draft'

export default function CustomerBank({ draft, setField }: CustomerFieldsProps) {
    return (
        <Card>
            <CardHeader><CardTitle>Bank</CardTitle></CardHeader>
            <CardContent>
                <FieldGroup>
                    <Field>
                        <FieldLabel htmlFor="customer-iban">IBAN</FieldLabel>
                        <Input id="customer-iban" maxLength={60} value={draft.iban}
                            onChange={(event) => setField('iban', event.target.value)} />
                    </Field>
                    <Field>
                        <FieldLabel htmlFor="customer-bic">BIC</FieldLabel>
                        <Input id="customer-bic" maxLength={60} value={draft.bic}
                            onChange={(event) => setField('bic', event.target.value)} />
                    </Field>
                </FieldGroup>
            </CardContent>
        </Card>
    )
}
