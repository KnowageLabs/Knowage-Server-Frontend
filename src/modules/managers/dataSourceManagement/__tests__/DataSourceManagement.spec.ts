import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import DataSourceManagement from '../DataSourceManagement.vue'

vi.mock('@/App.store', () => ({ default: () => ({ setError: vi.fn(), setInfo: vi.fn() }) }))

const renderDatasources = async (dialectNames: (string | null | undefined)[]) => {
    const datasources = dialectNames.map((dialectName, index) => ({ dsId: index, label: `Datasource ${index}`, dialectName }))
    const get = vi.fn().mockResolvedValueOnce({ data: datasources }).mockResolvedValueOnce({ data: [] }).mockResolvedValueOnce({ data: { userId: 'admin', isSuperadmin: true } })
    const wrapper = mount(DataSourceManagement, {
        global: {
            mocks: {
                $t: (key: string) => key,
                $http: { get },
                $route: { params: {} }
            },
            directives: {
                tooltip: (element, binding) => {
                    element.title = binding.value ?? ''
                }
            },
            stubs: {
                Listbox: {
                    props: ['options'],
                    template: '<div><slot v-for="option in options" :key="option.dsId" name="option" :option="option" /></div>'
                },
                Toolbar: { template: '<div><slot name="start" /><slot name="end" /></div>' },
                FabButton: true,
                Button: true,
                ProgressBar: true,
                RouterView: true
            }
        }
    })
    await flushPromises()
    return wrapper
}

describe('Datasource list icons', () => {
    it('renders the PostgreSQL and Redshift glyphs', async () => {
        const wrapper = await renderDatasources(['org.hibernate.dialect.PostgreSQLDialect', 'org.hibernate.dialect.RedShiftDialect'])
        const rows = wrapper.findAll('[data-test="list-item"]')

        expect(rows[0].find('.p-avatar-icon.db-postgresql').exists()).toBe(true)
        expect(rows[1].find('.p-avatar-icon.db-aws-redshift').exists()).toBe(true)
        wrapper.unmount()
    })

    it('renders a database fallback for unknown, empty or missing dialects', async () => {
        const wrapper = await renderDatasources(['custom.UnknownDialect', '', null, undefined])
        const rows = wrapper.findAll('[data-test="list-item"]')

        expect(rows).toHaveLength(4)
        rows.forEach((row) => expect(row.find('.p-avatar-icon.db-database').exists()).toBe(true))
        expect(rows[0].get('.datasource-icon').attributes('title')).toBe('custom.UnknownDialect')
        wrapper.unmount()
    })

    it('does not display another database brand for MySQL or Db2 and preserves the Spanner icon', async () => {
        const wrapper = await renderDatasources(['org.hibernate.dialect.MySQLDialect', 'org.hibernate.dialect.MySQLInnoDBDialect', 'org.hibernate.dialect.DB2400Dialect', 'org.hibernate.dialect.SpannerDialect'])
        const rows = wrapper.findAll('[data-test="list-item"]')

        rows.slice(0, 3).forEach((row) => expect(row.find('.p-avatar-icon.db-database').exists()).toBe(true))
        expect(rows[0].get('.datasource-icon').attributes('title')).toBe('MySQL')
        expect(rows[1].get('.datasource-icon').attributes('title')).toBe('MySQL - InnoDB')
        expect(rows[2].get('.datasource-icon').attributes('title')).toBe('IBM Db2 for i (AS/400)')
        expect(rows[3].find('.p-avatar-icon.db-google-spanner').exists()).toBe(true)
        wrapper.unmount()
    })
})
