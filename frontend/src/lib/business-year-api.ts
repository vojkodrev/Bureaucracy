import { getSelectedBusinessYear } from './business-year'
import { postGraphql } from './graphql'
import type { BusinessYear, BusinessYearResponse } from './business-year-types'

const businessYearQuery = `
    query BusinessYear($code: String!) {
        businessYear(code: $code) { year }
    }
`

const currentBusinessYearQuery = `
    query CurrentBusinessYear {
        currentBusinessYear { code year }
    }
`

const createBusinessYearMutation = `
    mutation CreateBusinessYear($businessYear: CreateBusinessYearInput!) {
        createBusinessYear(businessYear: $businessYear) { code description year derivedFrom }
    }
`

async function request<T>(query: string, variables?: Record<string, unknown>, signal?: AbortSignal) {
    return postGraphql<T>(query, variables, signal)
}

export async function createBusinessYear(businessYear: {
    code: string
    description: string
    year: number
    derivedFrom: string
}): Promise<BusinessYear> {
    const result = await request<{ data: { createBusinessYear: BusinessYear } }>(
        createBusinessYearMutation, { businessYear },
    )
    return result.data.createBusinessYear
}

export async function fetchBusinessYear(
    signal?: AbortSignal,
    code = getSelectedBusinessYear(),
): Promise<number | null> {
    const result = await request<BusinessYearResponse>(businessYearQuery, {
        code,
    }, signal)
    return result.data?.businessYear?.year ?? null
}

export async function findCurrentBusinessYear() {
    const result = await request<{
        data?: { currentBusinessYear: { code: string | null; year: number | null } | null }
    }>(currentBusinessYearQuery)
    const current = result.data?.currentBusinessYear
    if (current === null) return null
    if (!current?.code || current.year == null) throw new Error('No current business year exists')
    return { code: current.code, year: current.year }
}

export async function fetchCurrentBusinessYear() {
    const current = await findCurrentBusinessYear()
    if (!current) throw new Error('No current business year exists')
    return current
}

export async function fetchBusinessYearCodes(signal?: AbortSignal): Promise<Pick<BusinessYear, 'code' | 'year'>[]> {
    const result = await request<{
        data: { businessYears: { businessYears: Pick<BusinessYear, 'code' | 'year'>[] } }
    }>(`
        query BusinessYearCodes {
            businessYears(sortBy: "code", sortDirection: "desc", pageSize: 10000) {
                businessYears { code year }
            }
        }
    `, undefined, signal)
    return result.data.businessYears.businessYears
}

export async function fetchBusinessYearCode(
    year: number,
    preferredCode: string,
): Promise<string> {
    const businessYearCodes = await fetchBusinessYearCodes()
    const matches = businessYearCodes.filter((entry) => entry.year === year)
    const code = matches.find((entry) => entry.code === preferredCode)?.code
        ?? matches.find((entry) => entry.code)?.code
    if (!code) throw new Error(`No business year is configured for ${year}`)
    return code
}
