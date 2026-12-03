import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { Quasar } from 'quasar'
import { createI18n } from 'vue-i18n'
import KnChatSidePanel from '../KnChatSidePanel.vue'
import type { IChatBlock } from '../KnChatbot'

vi.mock('../KnCsvPreview.vue', () => ({ default: { template: '<div />' } }))

const query = 'SELECT * FROM sales'
const base = { conversationId: 1, invocationId: 'reply-1', createdAt: new Date(), question: 'Sales?' }
const items: IChatBlock[] = [
    { ...base, id: 'sql', type: 'sql_query', query },
    { ...base, id: 'file', type: 'artifacts', files: [{ name: 'sales.csv', path: 'sales.csv', ext: 'csv', title: 'Sales', description: '', sql_query: query }] }
]
let wrapper: ReturnType<typeof mount>

async function mountPanel(canSaveDataset = true, replyRunning = false) {
    wrapper = mount(KnChatSidePanel, {
        props: { items, width: 380, isMobile: false, canSaveDataset, replyRunning },
        global: { plugins: [Quasar, createI18n({ legacy: false, locale: 'en', missingWarn: false, fallbackWarn: false, messages: { en: {} } })] }
    })
    await flushPromises()
}

beforeEach(() => {
    HTMLElement.prototype.scrollIntoView = vi.fn()
})
afterEach(() => wrapper?.unmount())

describe('Chatbot dataset actions', () => {
    it('offers saving SQL queries and SQL-backed files and emits the exact query', async () => {
        await mountPanel()
        const actions = wrapper.findAll('[data-test="save-query-dataset"]')
        expect(actions).toHaveLength(2)
        await actions[0].trigger('click')
        await actions[1].trigger('click')
        expect(wrapper.emitted('save-query')).toEqual([[query], [query]])
    })

    it('hides save actions for users without creation permissions', async () => {
        await mountPanel(false)
        expect(wrapper.find('[data-test="save-query-dataset"]').exists()).toBe(false)
    })

    it('keeps the compact save action in the header without toggling the expander', async () => {
        await mountPanel()
        const entry = wrapper.find('.q-expansion-item')
        const header = entry.find('.kn-chat-artifacts__entry-header')
        const action = header.get('[data-test="save-query-dataset"]')

        expect(action.find('.q-icon').text()).toBe('save')
        expect(action.attributes('aria-label')).toBe('ai.dataset.saveAs')
        expect(entry.find('.kn-chat-artifacts__entry-body [data-test="save-query-dataset"]').exists()).toBe(false)
        await action.trigger('click')
        expect(entry.classes()).toContain('q-expansion-item--expanded')

        await header.trigger('click')
        expect(entry.classes()).toContain('q-expansion-item--collapsed')
        await action.trigger('click')
        expect(entry.classes()).toContain('q-expansion-item--collapsed')
        expect(wrapper.emitted('save-query')).toEqual([[query], [query]])
    })

    it('disables saving while a reply is streaming', async () => {
        await mountPanel(true, true)
        expect(wrapper.findAll('[data-test="save-query-dataset"]').every((button) => button.attributes('disabled') !== undefined)).toBe(true)
    })

    it('ignores unsupported Python artifacts without displaying their code or empty groups', async () => {
        await mountPanel()
        const python = { ...base, id: 'python', invocationId: 'python-only', question: 'Hidden Python code', type: 'python_code', code: 'print(1)' } as unknown as IChatBlock
        await wrapper.setProps({ items: [...items, python] })
        expect(wrapper.findAll('.kn-chat-artifacts__group')).toHaveLength(1)
        expect(wrapper.findAll('.kn-chat-artifacts__entry-body')).toHaveLength(2)
        expect(wrapper.text()).not.toContain('print(1)')
        expect(wrapper.text()).not.toContain('Hidden Python code')
    })

    it('shows the empty state when only an unsupported Python artifact is supplied', async () => {
        await mountPanel()
        const python = { ...base, id: 'python', type: 'python_code', code: 'print(1)' } as unknown as IChatBlock
        await wrapper.setProps({ items: [python] })
        expect(wrapper.find('.kn-chat-artifacts__group').exists()).toBe(false)
        expect(wrapper.find('.kn-chat-artifacts__empty').exists()).toBe(true)
    })
})
