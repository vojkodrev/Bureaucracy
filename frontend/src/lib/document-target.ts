import { getSelectedBusinessYear, setSelectedBusinessYear } from './business-year'
import { fetchBusinessYear, findCurrentBusinessYear } from './business-year-api'

export type DocumentTarget = {
    code: string
    year: number
    date: Date
    isFallback: boolean
}

export async function resolveDocumentTarget(
    documentDate?: Date,
    documentYear?: number | null,
): Promise<DocumentTarget> {
    const code = getSelectedBusinessYear()
    const current = await findCurrentBusinessYear()
    if (current) return { ...current, date: new Date(), isFallback: false }

    const year = documentYear ?? await fetchBusinessYear(undefined, code)
    if (year == null) throw new Error('The document business year could not be loaded')
    const date = documentDate?.getFullYear() === year ? documentDate : new Date(year, 0, 1)
    return { code, year, date, isFallback: true }
}

export function selectDocumentTarget(
    target: DocumentTarget,
    setBusinessYear?: (year: number) => void,
) {
    if (target.code !== getSelectedBusinessYear()) setSelectedBusinessYear(target.code)
    setBusinessYear?.(target.year)
}

export async function findConversionMatch(
    findExisting: (number: string, code: string) => Promise<string | null>,
    number: string,
    referenceCode: string,
    targetCode: string,
    isPending: () => boolean,
) {
    const match = await findExisting(number, referenceCode)
    if (match || referenceCode === targetCode || !isPending()) return match
    return findExisting(number, targetCode)
}
