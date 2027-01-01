import { getSelectedBusinessYear, setSelectedBusinessYear } from './business-year'
import { fetchBusinessYear, findCurrentBusinessYear } from './business-year-api'

export async function resolveDuplicateTarget(documentDate?: Date, documentYear?: number | null) {
    const code = getSelectedBusinessYear()
    const current = await findCurrentBusinessYear()
    if (current) return { ...current, date: new Date() }

    const year = documentYear ?? await fetchBusinessYear(undefined, code)
    if (year == null) throw new Error('The document business year could not be loaded')
    const date = documentDate?.getFullYear() === year ? documentDate : new Date(year, 0, 1)
    return { code, year, date }
}

export function selectDuplicateTarget(
    target: { code: string; year: number },
    setBusinessYear?: (year: number) => void,
) {
    if (target.code !== getSelectedBusinessYear()) setSelectedBusinessYear(target.code)
    setBusinessYear?.(target.year)
}
