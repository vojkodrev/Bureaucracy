import { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import ErrorAlert from '@/components/ErrorAlert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter } from '@/components/ui/card'
import {
    Combobox,
    ComboboxContent,
    ComboboxEmpty,
    ComboboxInput,
    ComboboxItem,
    ComboboxList,
} from '@/components/ui/combobox'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { NumberInput } from '@/components/ui/number-input'
import { fetchBusinessYearCodes } from '@/lib/business-year-api'

type SourceBusinessYearOption = {
    code: string
    label: string
}

export default function AddBusinessYearPage() {
    const [sourceOptions, setSourceOptions] = useState<SourceBusinessYearOption[] | null>(null)
    const [error, setError] = useState<string | null>(null)
    const isLoading = sourceOptions === null && error === null

    useEffect(() => {
        const controller = new AbortController()

        void fetchBusinessYearCodes(controller.signal)
            .then((businessYears) => {
                if (controller.signal.aborted) return
                setSourceOptions(businessYears.flatMap(({ code, year }) =>
                    code ? [{ code, label: `${code} — ${year ?? 'Unknown year'}` }] : [],
                ))
            })
            .catch((requestError: unknown) => {
                if (controller.signal.aborted) return
                setError(requestError instanceof Error ? requestError.message : 'Loading business years failed')
            })

        return () => controller.abort()
    }, [])

    return (
        <div className="p-4">
            {error && (
                <div className="mb-6 max-w-2xl">
                    <ErrorAlert
                        title="Business years could not be loaded"
                        description="The source business year list could not be retrieved."
                        error={error}
                    />
                </div>
            )}
            <form className="max-w-2xl" onSubmit={(event) => event.preventDefault()}>
                <Card>
                    <CardContent>
                        <FieldGroup>
                            <div className="grid gap-6 sm:grid-cols-2">
                                <Field>
                                    <FieldLabel htmlFor="business-year-code">Code</FieldLabel>
                                    <Input id="business-year-code" name="code" />
                                </Field>
                                <Field>
                                    <FieldLabel htmlFor="business-year-description">Description</FieldLabel>
                                    <Input id="business-year-description" name="description" />
                                </Field>
                                <Field>
                                    <FieldLabel htmlFor="business-year-year">Business year</FieldLabel>
                                    <NumberInput id="business-year-year" name="year" min="1" max="9999" />
                                </Field>
                                <Field>
                                    <FieldLabel htmlFor="business-year-derived-from">Derived from</FieldLabel>
                                    <Combobox
                                        items={sourceOptions ?? []}
                                        name="derivedFrom"
                                        disabled={sourceOptions === null}
                                        itemToStringLabel={(option) => option.label}
                                        itemToStringValue={(option) => option.code}
                                    >
                                        <ComboboxInput
                                            id="business-year-derived-from"
                                            disabled={sourceOptions === null}
                                            placeholder={isLoading ? 'Loading business years…' : 'Select a business year'}
                                        />
                                        <ComboboxContent>
                                            <ComboboxEmpty>No business years found</ComboboxEmpty>
                                            <ComboboxList>
                                                {(option: SourceBusinessYearOption) => (
                                                    <ComboboxItem key={option.code} value={option}>
                                                        {option.label}
                                                    </ComboboxItem>
                                                )}
                                            </ComboboxList>
                                        </ComboboxContent>
                                    </Combobox>
                                </Field>
                            </div>
                        </FieldGroup>
                    </CardContent>
                    <CardFooter className="gap-2">
                        <Button type="submit" disabled>
                            <Plus />
                            Create
                        </Button>
                    </CardFooter>
                </Card>
            </form>
        </div>
    )
}
