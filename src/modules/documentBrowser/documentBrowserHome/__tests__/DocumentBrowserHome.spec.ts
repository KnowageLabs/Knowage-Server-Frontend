import { describe, expect, it, vi } from 'vitest'
import DocumentBrowserHome from '../DocumentBrowserHome.vue'

vi.mock('../DocumentBrowserHint.vue', () => ({ default: {} }))
vi.mock('../DocumentBrowserTree.vue', () => ({ default: {} }))
vi.mock('../tables/DocumentBrowserTable.vue', () => ({ default: {} }))
vi.mock('../breadcrumbs/DocumentBrowserBreadcrumb.vue', () => ({ default: {} }))
vi.mock('../sidebar/DocumentBrowserSidebar.vue', () => ({ default: {} }))

describe('document browser global search', () => {
    it('preserves special characters in the search term and requests all search attributes', async () => {
        const documents = [{ id: 1, label: 'sales-report', name: 'Sales & Margin #1 + 20%' }]
        const get = vi.fn().mockResolvedValue({ data: documents })
        const context = {
            searchWord: 'Sales & Margin #1 + 20%',
            loading: false,
            searchedDocuments: [],
            searchExecuted: false,
            $http: { get }
        }

        await DocumentBrowserHome.methods!.loadSearchDocuments.call(context as any)

        const url = new URL(get.mock.calls[0][0], 'https://knowage.example')
        expect(url.searchParams.get('searchAttributes')).toBe('all')
        expect(url.searchParams.get('searchKey')).toBe(context.searchWord)
        expect(url.hash).toBe('')
        expect(context.searchedDocuments).toEqual(documents)
        expect(context.searchExecuted).toBe(true)
        expect(context.loading).toBe(false)
    })
})
