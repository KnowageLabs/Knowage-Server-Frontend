import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import axios from 'axios'
import mainStore from '@/App.store'
import { useChatDatasetSave } from '../useChatDatasetSave'

vi.mock('axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }))

const query = 'SELECT country, SUM(amount)\nFROM sales\nGROUP BY country'
const onSaved = vi.fn()
let controller: ReturnType<typeof useChatDatasetSave>
let wrapper: ReturnType<typeof mount>

async function openDialog(source = 'Sales', sql = query) {
    wrapper = mount(
        defineComponent({
            setup() {
                controller = useChatDatasetSave(sql, source, onSaved)
                return () => null
            }
        })
    )
    await flushPromises()
}

function fillDetails() {
    controller.form.value.label = 'ai_sales'
    controller.form.value.name = 'AI sales'
}

beforeEach(() => {
    vi.resetAllMocks()
    setActivePinia(createPinia())
    mainStore().user = { functionalities: ['DatasetManagement'] }
    vi.spyOn(mainStore(), 'setInfo').mockImplementation(() => {})
    vi.mocked(axios.get).mockImplementation(async (url) => ({
        data: url.includes('DS_SCOPE') ? [{ VALUE_ID: 1, VALUE_CD: 'USER' }, { VALUE_ID: 2, VALUE_CD: 'ENTERPRISE' }] : url.includes('DATASET_CATEGORY') ? [{ VALUE_ID: 3, VALUE_CD: 'Sales category' }] : [{ label: 'Sales' }, { label: 'Other' }]
    }))
    vi.mocked(axios.post).mockResolvedValue({ data: { id: 42 } })
})

afterEach(() => wrapper?.unmount())

describe('Saving an AI query as a dataset', () => {
    it('prefills the model datasource and private scope, then saves the original SQL with calculated metadata', async () => {
        await openDialog()
        expect(controller.form.value.scopeCd).toBe('USER')
        expect(axios.get).not.toHaveBeenCalledWith(expect.stringContaining('/datasources'))
        expect(controller.canSave.value).toBe(false)
        fillDetails()
        controller.form.value.label = ' ai_sales '
        await controller.save()
        expect(axios.post).toHaveBeenCalledWith(expect.stringContaining('/restful-services/1.0/datasets/'), {
            label: 'ai_sales',
            name: 'AI sales',
            description: '',
            dataSource: 'Sales',
            scopeCd: 'USER',
            catTypeVn: '',
            scopeId: 1,
            catTypeId: '',
            dsTypeCd: 'Query',
            query,
            pars: [],
            meta: [],
            recalculateMetadata: true,
            isPersisted: false,
            isPersistedHDFS: false
        })
        expect(onSaved).toHaveBeenCalledOnce()
        expect(mainStore().setInfo).toHaveBeenCalledOnce()
    })

    it('does not save when the business model has no datasource', async () => {
        await openDialog('')
        fillDetails()
        await controller.save()
        expect(axios.post).not.toHaveBeenCalled()
    })

    it('requires a valid category for a shared scope and includes its code and ID', async () => {
        await openDialog()
        fillDetails()
        controller.form.value.scopeCd = 'ENTERPRISE'
        expect(controller.categoryRequired.value).toBe(true)
        await controller.save()
        expect(axios.post).not.toHaveBeenCalled()
        controller.form.value.catTypeVn = 'Sales category'
        await controller.save()
        expect(axios.post).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ scopeCd: 'ENTERPRISE', scopeId: 2, catTypeVn: 'Sales category', catTypeId: 3 }))
    })

    it.each([
        ['label', '   '],
        ['name', ''],
        ['label', 'a'.repeat(51)],
        ['name', 'a'.repeat(51)],
        ['description', 'a'.repeat(161)],
        ['label', '<invalid>'],
        ['scopeCd', 'Unknown']
    ])('does not save with invalid %s (%s)', async (field, value) => {
        await openDialog()
        fillDetails()
        controller.form.value[field] = value
        await controller.save()
        expect(axios.post).not.toHaveBeenCalled()
    })

    it('does not save an empty query', async () => {
        await openDialog('Sales', ' \n ')
        fillDetails()
        await controller.save()
        expect(axios.post).not.toHaveBeenCalled()
    })

    it('does not create datasets without the existing dataset management permission', async () => {
        mainStore().user = { functionalities: ['SelfServiceDatasetManagement'] }
        await openDialog()
        fillDetails()
        await controller.save()
        expect(axios.post).not.toHaveBeenCalled()
    })

    it('allows retrying failed option loading without losing entered details', async () => {
        vi.mocked(axios.get).mockRejectedValueOnce(new Error('Unavailable'))
        await openDialog()
        fillDetails()
        expect(controller.error.value).toBe('ai.dataset.loadError')
        expect(controller.canSave.value).toBe(false)
        await controller.loadOptions()
        expect(controller.error.value).toBe('')
        expect(controller.form.value.name).toBe('AI sales')
        expect(controller.canSave.value).toBe(true)
    })

    it('keeps the dialog and all values after a save failure, allowing a retry', async () => {
        vi.mocked(axios.post).mockRejectedValueOnce(new Error('Duplicate label'))
        await openDialog()
        fillDetails()
        await controller.save()
        expect(controller.error.value).toBe('ai.dataset.saveError')
        expect(controller.form.value.label).toBe('ai_sales')
        expect(controller.saving.value).toBe(false)
        expect(onSaved).not.toHaveBeenCalled()
        expect(mainStore().setInfo).not.toHaveBeenCalled()
        await controller.save()
        expect(onSaved).toHaveBeenCalledOnce()
    })

    it('prevents duplicate submissions while the request is pending', async () => {
        let finish!: (value: any) => void
        vi.mocked(axios.post).mockReturnValueOnce(new Promise((resolve) => (finish = resolve)))
        await openDialog()
        fillDetails()
        const request = controller.save()
        expect(controller.saving.value).toBe(true)
        await controller.save()
        expect(axios.post).toHaveBeenCalledOnce()
        finish({ data: { id: 42 } })
        await request
        expect(controller.saving.value).toBe(false)
    })
})
