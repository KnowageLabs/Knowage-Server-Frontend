import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { Quasar } from 'quasar'
import { createI18n } from 'vue-i18n'
import { createPinia, setActivePinia } from 'pinia'
import axios from 'axios'
import mainStore from '@/App.store'
import KnChatDatasetDialog from '../KnChatDatasetDialog.vue'

vi.mock('axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

let wrapper: ReturnType<typeof mount>

beforeEach(() => {
    vi.resetAllMocks()
    setActivePinia(createPinia())
    mainStore().user = { functionalities: ['DatasetManagement'] }
    vi.spyOn(mainStore(), 'setInfo').mockImplementation(() => {})
    vi.mocked(axios.get).mockImplementation(async (url) => ({ data: url.includes('DS_SCOPE') ? [{ VALUE_ID: 1, VALUE_CD: 'USER' }] : [] }))
    vi.mocked(axios.post).mockResolvedValue({ data: { id: 42 } })
})

afterEach(() => wrapper?.unmount())

async function openDialog() {
    wrapper = mount(KnChatDatasetDialog, {
        props: { query: 'SELECT * FROM sales', dataSourceLabel: 'Sales database' },
        global: { plugins: [Quasar, createI18n({ legacy: false, locale: 'en', missingWarn: false, fallbackWarn: false, messages: { en: {} } })], stubs: { QDialog: { template: '<div><slot /></div>' } } }
    })
    await flushPromises()
}

describe('Chatbot dataset dialog', () => {
    it('reuses the model datasource as read-only and submits only after the missing details are entered', async () => {
        await openDialog()
        const datasource = wrapper.get('[data-test="dataset-datasource"]').element as HTMLInputElement
        expect(datasource.value).toBe('Sales database')
        expect(datasource.readOnly).toBe(true)
        const button = wrapper.get('[data-test="save-dataset"]').element as HTMLButtonElement
        expect(button.disabled).toBe(true)

        await wrapper.get('[data-test="dataset-label"]').setValue('ai_sales')
        await wrapper.get('[data-test="dataset-name"]').setValue('AI sales')
        await flushPromises()
        expect(button.disabled).toBe(false)
        await wrapper.findComponent({ name: 'QForm' }).trigger('submit')
        await flushPromises()

        expect(axios.post).toHaveBeenCalledWith(expect.stringContaining('/1.0/datasets/'), expect.objectContaining({ dataSource: 'Sales database', query: 'SELECT * FROM sales', label: 'ai_sales', name: 'AI sales' }))
        expect(wrapper.emitted('close')).toHaveLength(1)
    })

    it('keeps entered details and the dialog open when the server rejects the dataset', async () => {
        vi.mocked(axios.post).mockRejectedValueOnce(new Error('Duplicate label'))
        await openDialog()
        await wrapper.get('[data-test="dataset-label"]').setValue('ai_sales')
        await wrapper.get('[data-test="dataset-name"]').setValue('AI sales')
        await flushPromises()
        await wrapper.findComponent({ name: 'QForm' }).trigger('submit')
        await flushPromises()

        expect(wrapper.emitted('close')).toBeUndefined()
        expect(wrapper.get('[role="alert"]').text()).toContain('ai.dataset.saveError')
        expect((wrapper.get('[data-test="dataset-label"]').element as HTMLInputElement).value).toBe('ai_sales')
    })
})
