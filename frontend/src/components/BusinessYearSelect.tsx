import {
    Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList,
} from '@/components/ui/combobox'
import type { BusinessYear } from '@/lib/business-year-types'

type BusinessYearOption = {
    code: string
    label: string
}

type Props = {
    id: string
    name?: string
    years: Pick<BusinessYear, 'code' | 'year'>[]
    excludedCode?: string
    loading: boolean
    disabled: boolean
    onChange?: (code: string) => void
}

export default function BusinessYearSelect({ id, name, years, excludedCode, loading, disabled, onChange }: Props) {
    const options = years.flatMap(({ code, year }) =>
        code && code !== excludedCode ? [{ code, label: `${code} — ${year ?? 'Unknown year'}` }] : [],
    )

    return (
        <Combobox<BusinessYearOption>
            items={options}
            name={name}
            disabled={disabled}
            required
            itemToStringLabel={(option) => option.label}
            itemToStringValue={(option) => option.code}
            isItemEqualToValue={(option, selected) => option.code === selected.code}
            onValueChange={(option) => onChange?.(option?.code ?? '')}
        >
            <ComboboxInput
                id={id}
                disabled={disabled}
                placeholder={loading ? 'Loading business years…' : 'Select a business year'}
            />
            <ComboboxContent>
                <ComboboxEmpty>No business years found</ComboboxEmpty>
                <ComboboxList>
                    {(option: BusinessYearOption) => (
                        <ComboboxItem key={option.code} value={option}>{option.label}</ComboboxItem>
                    )}
                </ComboboxList>
            </ComboboxContent>
        </Combobox>
    )
}
