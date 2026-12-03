import { describe, expect, it } from 'vitest'
import { shallowMount } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import WidgetEditorParameters from '../WidgetEditorParameters.vue'
import WidgetTagsDialog from '../../WidgetTagsDialog.vue'

const QSelect = { name: 'QSelect', props: ['modelValue'], emits: ['update:modelValue'], template: '<div />' }
const QCheckbox = { name: 'QCheckbox', props: ['modelValue', 'disable'], emits: ['update:modelValue'], template: '<div />' }

describe('parameter tag editor', () => {
    it('emits the selected value or description and clears the tag without a selection', async () => {
        const wrapper = shallowMount(WidgetEditorParameters, {
            props: { dashboardId: 'dashboard' },
            global: {
                plugins: [createTestingPinia({ stubActions: false, initialState: { dashboardStore: { dashboards: { dashboard: { drivers: [{ urlName: 'first', name: 'First' }, { urlName: 'second', name: 'Second' }] } } } } })],
                mocks: { $t: (key: string) => key },
                stubs: { QSelect, QCheckbox }
            }
        })
        const select = wrapper.findComponent(QSelect)
        const checkbox = wrapper.findComponent(QCheckbox)
        expect(checkbox.props('modelValue')).toBe(false)
        expect(checkbox.props('disable')).toBe(true)

        select.vm.$emit('update:modelValue', 'first')
        await wrapper.vm.$nextTick()
        expect(wrapper.emitted('insertChanged')?.at(-1)).toEqual(["[kn-parameter='first']"])
        checkbox.vm.$emit('update:modelValue', true)
        await wrapper.vm.$nextTick()
        expect(wrapper.emitted('insertChanged')?.at(-1)).toEqual(["[kn-parameter='first' description]"])
        select.vm.$emit('update:modelValue', 'second')
        await wrapper.vm.$nextTick()
        expect(wrapper.emitted('insertChanged')?.at(-1)).toEqual(["[kn-parameter='second' description]"])
        checkbox.vm.$emit('update:modelValue', false)
        await wrapper.vm.$nextTick()
        expect(wrapper.emitted('insertChanged')?.at(-1)).toEqual(["[kn-parameter='second']"])
        select.vm.$emit('update:modelValue', '')
        await wrapper.vm.$nextTick()
        expect(wrapper.emitted('insertChanged')?.at(-1)).toEqual([''])
    })

    it('clears the previously selected parameter when reopening the tag dialog', async () => {
        const wrapper = shallowMount(WidgetTagsDialog, {
            props: { visible: true, mode: 'parameters', widgetModel: { dataset: null } as any, variables: [], dashboardId: 'dashboard' },
            global: { mocks: { $t: (key: string) => key } }
        })
        wrapper.vm.onInsertChanged("[kn-parameter='first' description]")
        await wrapper.setProps({ visible: false })
        await wrapper.setProps({ visible: true })
        expect(wrapper.vm.forInsert).toBe('')
    })
})
