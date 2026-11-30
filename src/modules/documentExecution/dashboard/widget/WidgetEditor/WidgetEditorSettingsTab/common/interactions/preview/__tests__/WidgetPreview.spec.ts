import { shallowMount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import WidgetPreview from '../WidgetPreview.vue'

vi.mock('@/modules/documentExecution/dashboard/Dashboard.store', () => ({
    default: () => ({
        getDashboard: () => ({
            drivers: [{ urlName: 'Prova', name: 'Prova' }],
            configuration: { datasets: [], variables: [{ name: 'region' }] }
        })
    })
}))
vi.mock('@/modules/documentExecution/dashboard/DashboardHelpers', () => ({ emitter: { on: vi.fn(), off: vi.fn() } }))
vi.mock('../WidgetPreviewParameterList.vue', () => ({ default: { template: '<div />' } }))
vi.mock('../../../styleToolbar/WidgetEditorStyleToolbar.vue', () => ({ default: { template: '<div />' } }))

const mountPreview = (enabled = true) => {
    const preview = { enabled, type: 'allRow', parameters: [], exportFileName: 'Sales' }
    const wrapper = shallowMount(WidgetPreview, {
        props: {
            dashboardId: 'dashboard',
            widgetModel: { type: 'table', columns: [], settings: { interactions: { preview } } } as any,
            datasets: [],
            selectedDatasets: []
        },
        global: {
            mocks: { $t: (key: string) => key },
            stubs: {
                Button: { props: ['label', 'disabled'], template: '<button :disabled="disabled">{{ label }}</button>' },
                Dropdown: { props: ['scrollHeight'], template: '<div />' }
            }
        }
    })
    return { wrapper, preview }
}

describe('dataset preview filename settings on 9.0', () => {
    it('edits the filename and appends driver and variable placeholders with PrimeVue controls', async () => {
        const { wrapper, preview } = mountPreview()
        try {
            const input = wrapper.findComponent({ name: 'InputText' })
            input.vm.$emit('update:modelValue', "Report'")
            await wrapper.vm.$nextTick()
            expect(preview.exportFileName).toBe("Report'")
            await wrapper.findAll('button')[0].trigger('click')
            await wrapper.findAll('button')[1].trigger('click')
            expect(preview.exportFileName).toBe("Report' $P{Prova} $V{region}")
        } finally {
            wrapper.unmount()
        }
    })

    it('disables the filename controls when preview interactions are disabled', () => {
        const { wrapper } = mountPreview(false)
        try {
            expect(wrapper.findComponent({ name: 'InputText' }).attributes('disabled')).toBeDefined()
            expect(wrapper.findAll('button').every((button) => button.attributes('disabled') !== undefined)).toBe(true)
        } finally {
            wrapper.unmount()
        }
    })
})
