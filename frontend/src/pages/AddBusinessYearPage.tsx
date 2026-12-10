import { useEffect, useState, type FormEvent } from 'react'
import { Plus } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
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
import { createBusinessYear, fetchBusinessYearCodes } from '@/lib/business-year-api'
import { toast } from '@/lib/toast'

type SourceBusinessYearOption = {
    code: string
    label: string
}

export default function AddBusinessYearPage() {
    const navigate = useNavigate()
    const [sourceOptions, setSourceOptions] = useState<SourceBusinessYearOption[] | null>(null)
    const [error, setError] = useState<string | null>(null)
    const [createError, setCreateError] = useState<string | null>(null)
    const [isCreating, setIsCreating] = useState(false)
    const isLoading = sourceOptions === null && error === null
    const sourceDisabled = sourceOptions === null || isCreating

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

    async function submitBusinessYear(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        if (isCreating) return

        const fields = new FormData(event.currentTarget)
        const code = String(fields.get('code') ?? '').trim()
        const description = String(fields.get('description') ?? '').trim()
        const year = Number(fields.get('year'))
        const derivedFrom = String(fields.get('derivedFrom') ?? '')
        if (!description || !sourceOptions?.some((option) => option.code === derivedFrom)) {
            setCreateError('Enter a description and select a source business year.')
            return
        }

        setCreateError(null)
        setIsCreating(true)
        try {
            const businessYear = await createBusinessYear({ code, description, year, derivedFrom })
            toast.add({ title: `Business year ${businessYear.code} created`, type: 'success' })
            navigate('/business-years', { replace: true })
        } catch (requestError) {
            setCreateError(requestError instanceof Error ? requestError.message : 'Creating the business year failed')
        } finally {
            setIsCreating(false)
        }
    }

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
            {createError && (
                <div className="mb-6 max-w-2xl">
                    <ErrorAlert title="Business year could not be created" description="" error={createError} />
                </div>
            )}
            <form className="max-w-2xl" onSubmit={submitBusinessYear}>
                <Card>
                    <CardContent>
                        <FieldGroup>
                            <fieldset className="grid gap-6 sm:grid-cols-2" disabled={isCreating}>
                                <Field>
                                    <FieldLabel htmlFor="business-year-code">Code</FieldLabel>
                                    <Input id="business-year-code" name="code" inputMode="numeric" pattern="[0-9]{2}" maxLength={2} required />
                                </Field>
                                <Field>
                                    <FieldLabel htmlFor="business-year-description">Description</FieldLabel>
                                    <Input id="business-year-description" name="description" maxLength={50} required />
                                </Field>
                                <Field>
                                    <FieldLabel htmlFor="business-year-year">Business year</FieldLabel>
                                    <NumberInput id="business-year-year" name="year" min="1" max="9999" required />
                                </Field>
                                <Field>
                                    <FieldLabel htmlFor="business-year-derived-from">Derived from</FieldLabel>
                                    <Combobox
                                        items={sourceOptions ?? []}
                                        name="derivedFrom"
                                        disabled={sourceDisabled}
                                        required
                                        itemToStringLabel={(option) => option.label}
                                        itemToStringValue={(option) => option.code}
                                    >
                                        <ComboboxInput
                                            id="business-year-derived-from"
                                            disabled={sourceDisabled}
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
                            </fieldset>
                        </FieldGroup>
                    </CardContent>
                    <CardFooter className="gap-2">
                        <Button type="submit" disabled={isCreating || !sourceOptions?.length}>
                            <Plus />
                            {isCreating ? 'Creating…' : 'Create'}
                        </Button>
                    </CardFooter>
                </Card>
            </form>
        </div>
    )
}
