import { getSelectedBusinessYear } from '@/lib/business-year'
import { isStorageOnlyUser } from '@/lib/auth'
import { postGraphql } from '@/lib/graphql'
import { optionalFilter } from '@/lib/filters'
import {
    defaultPage,
    defaultPageSize,
    maximumPageSize,
    positiveInteger,
} from '@/lib/pagination'
import type { ProductPage } from '@/lib/product-types'
import type { ProductSearchForm } from './types'

type SearchProductsResponse = {
    data?: { searchProducts: ProductPage }
    errors?: { message: string }[]
}

function searchProductsQuery() {
    const pricingFields = isStorageOnlyUser() ? '' : 'netPrice grossPrice taxRate taxCode'
    return `
    query SearchProducts(
        $businessYear: String!
        $productCode: String
        $productName: String
        $similarName: String
        $sortBy: String
        $sortDirection: String
        $page: Int
        $pageSize: Int
    ) {
        searchProducts(
            businessYear: $businessYear
            productCode: $productCode
            productName: $productName
            similarName: $similarName
            sortBy: $sortBy
            sortDirection: $sortDirection
            page: $page
            pageSize: $pageSize
        ) {
            products {
                id
                productCode
                name
                unit
                invoiceCount
                ${pricingFields}
            }
            totalCount
            page
            pageSize
            totalPages
        }
    }
`
}

export async function fetchProductSearch(
    search: ProductSearchForm,
    similarName: string | undefined,
    signal?: AbortSignal,
): Promise<ProductPage | null> {
    const result = await postGraphql<SearchProductsResponse>(searchProductsQuery(), {
        businessYear: getSelectedBusinessYear(),
        productCode: optionalFilter(search.productCode),
        productName: optionalFilter(search.productName),
        similarName: optionalFilter(similarName ?? ''),
        sortBy: search.sortBy || null,
        sortDirection: search.sortDirection || null,
        page: positiveInteger(search.page, defaultPage),
        pageSize: Math.min(
            positiveInteger(search.pageSize, defaultPageSize),
            maximumPageSize,
        ),
    }, signal)
    return result.data?.searchProducts ?? null
}
