import { describe, expect, it, vi } from 'vitest'
import { shallowMount } from '@vue/test-utils'
import HighchartsBreadcrumbSettings from '../HighchartsBreadcrumbSettings.vue'

const { emit } = vi.hoisted(() => ({ emit: vi.fn() }))
vi.mock('@/modules/documentExecution/dashboard/DashboardHelpers', () => ({ emitter: { emit } }))

const QInputStub = {
    props: ['modelValue', 'label', 'placeholder'],
    emits: ['update:modelValue', 'change'],
    template: '<input :value="modelValue" :aria-label="label" @input="$emit(\'update:modelValue\', $event.target.value)" @change="$emit(\'change\')" />'
}

const createWidget = () =>
    ({
        id: 'treemap',
        columns: [
            { columnName: 'Family', fieldType: 'ATTRIBUTE' },
            { columnName: 'Category', alias: 'Product category', fieldType: 'ATTRIBUTE' },
            { columnName: 'Quarter', fieldType: 'ATTRIBUTE' }
        ],
        settings: {
            configuration: {
                breadcrumbs: {
                    rootLabel: 'Overview $P{year}',
                    labelTemplate: '{name} $V{currency}',
                    levelLabels: [{ columnName: 'Category', label: 'Selected {name}' }]
                }
            }
        }
    }) as any

const mountSettings = (widgetModel = createWidget()) =>
    shallowMount(HighchartsBreadcrumbSettings, {
        props: { widgetModel },
        global: { mocks: { $t: (key: string) => key }, stubs: { QInput: QInputStub } }
    })

describe('treemap breadcrumb settings', () => {
    it('loads column-specific labels by name when attributes are reordered and excludes leaf-only levels', async () => {
        const widget = createWidget()
        const wrapper = mountSettings(widget)
        expect(wrapper.findAll('input')).toHaveLength(4)
        expect(wrapper.findAll('input')[3].element.value).toBe('Selected {name}')

        await wrapper.setProps({ widgetModel: { ...widget, columns: [widget.columns[1], widget.columns[0], widget.columns[2]] } })

        expect(wrapper.findAll('input')[2].attributes('aria-label')).toBe('Product category')
        expect(wrapper.findAll('input')[2].element.value).toBe('Selected {name}')
        wrapper.unmount()
    })

    it('saves unresolved templates independently from the editor draft and requests only a breadcrumb refresh', async () => {
        const widget = createWidget()
        const wrapper = mountSettings(widget)
        emit.mockClear()

        await wrapper.findAll('input')[0].setValue('All $P{year} $V{currency}')

        expect(widget.settings.configuration.breadcrumbs.rootLabel).toBe('All $P{year} $V{currency}')
        expect(widget.settings.configuration.breadcrumbs).not.toBe(wrapper.vm.model)
        expect(widget.settings.configuration.breadcrumbs.levelLabels).not.toBe(wrapper.vm.model.levelLabels)
        expect(emit).toHaveBeenCalledWith('refreshChart', { id: 'treemap', breadcrumbsOnly: true })
        wrapper.unmount()
    })
})
