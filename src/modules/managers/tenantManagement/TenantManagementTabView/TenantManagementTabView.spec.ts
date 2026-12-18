import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, shallowMount } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import { defineComponent } from 'vue'
import TenantManagementTabView from './TenantManagementTabView.vue'
import mainStore from '@/App.store'

const QBtn = defineComponent({ name: 'q-btn', props: { disable: Boolean }, template: '<button :disabled="disable"><slot /></button>' })
const get = vi.fn()
const post = vi.fn()
const replace = vi.fn()

describe('Tenant management save routing', () => {
    let wrapper: ReturnType<typeof shallowMount>
    let pinia: ReturnType<typeof createTestingPinia>

    beforeEach(() => {
        vi.clearAllMocks()
        get.mockResolvedValue({ data: { root: [{ ID: 1, LABEL: 'Pagoda', CHECKED: true }] } })
        post.mockResolvedValue({ data: {} })
        pinia = createTestingPinia({ createSpy: vi.fn })
    })
    afterEach(() => wrapper?.unmount())

    async function mountPage() {
        wrapper = shallowMount(TenantManagementTabView, {
            props: { selectedTenant: { TENANT_ID: '1', TENANT_NAME: 'DEFAULT_TENANT' }, licenses: [] },
            global: {
                plugins: [pinia],
                renderStubDefaultSlot: true,
                mocks: { $t: (key: string) => key, $http: { get, post }, $router: { replace } },
                stubs: { QBtn, QToolbar: true, QToolbarTitle: true, QTooltip: true, QCard: true, QCardSection: true, QTable: true, ProgressBar: true }
            }
        })
        await flushPromises()
    }

    it('saves a logo without updating tenant associations, even with no selected datasource', async () => {
        await mountPage()
        wrapper.vm.listOfSelectedDataSources = null
        wrapper.vm.onFieldChange({ fieldName: 'TENANT_IMAGE', value: 'data:image/png;base64,new' })

        await wrapper.vm.handleSubmit()

        expect(post).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(/\/restful-services\/multitenant\/DEFAULT_TENANT\/logos$/), { TENANT_IMAGE: 'data:image/png;base64,new' })
        expect(replace).toHaveBeenCalledWith('/tenants-management')
    })

    it('sends logo removal to the dedicated endpoint', async () => {
        await mountPage()
        wrapper.vm.onFieldChange({ fieldName: 'TENANT_IMAGE_WIDE', value: 'DELETE' })

        await wrapper.vm.handleSubmit()

        expect(post).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(/\/DEFAULT_TENANT\/logos$/), { TENANT_IMAGE_WIDE: 'DELETE' })
    })

    it('disables the save button until the logo request completes', async () => {
        await mountPage()
        wrapper.vm.onFieldChange({ fieldName: 'TENANT_IMAGE', value: 'data:image/png;base64,new' })
        let complete: (response: { data: object }) => void = () => {}
        post.mockImplementationOnce(() => new Promise((resolve) => (complete = resolve)))

        const saving = wrapper.vm.handleSubmit()
        await wrapper.vm.$nextTick()

        expect(wrapper.get('[data-test="submit-button"]').attributes()).toHaveProperty('disabled')
        expect(replace).not.toHaveBeenCalled()
        complete({ data: {} })
        await saving
        expect(wrapper.vm.loading).toBe(false)
    })

    it('does not write logos if saving other modified settings fails', async () => {
        await mountPage()
        wrapper.vm.setSelectedDataSources()
        wrapper.vm.onFieldChange({ fieldName: 'TENANT_IMAGE', value: 'data:image/png;base64,new' })
        post.mockRejectedValueOnce(new Error('Datasource update failed'))

        await expect(wrapper.vm.handleSubmit()).rejects.toThrow('Datasource update failed')

        expect(post).toHaveBeenCalledOnce()
        expect(post.mock.calls[0][0]).toMatch(/\/multitenant\/save$/)
        expect(post.mock.calls[0][1]).not.toHaveProperty('TENANT_IMAGE')
        expect(wrapper.vm.loading).toBe(false)
        expect(mainStore(pinia).setInfo).not.toHaveBeenCalled()
        expect(replace).not.toHaveBeenCalled()
    })

    it('saves mixed settings and logo changes through separate endpoints', async () => {
        await mountPage()
        wrapper.vm.onFieldChange({ fieldName: 'TENANT_MFA', value: true })
        wrapper.vm.onFieldChange({ fieldName: 'TENANT_IMAGE', value: 'data:image/png;base64,new' })

        await wrapper.vm.handleSubmit()

        expect(post).toHaveBeenCalledTimes(2)
        expect(post.mock.calls[0][0]).toMatch(/\/multitenant\/save$/)
        expect(post.mock.calls[0][1]).toMatchObject({ TENANT_MFA: true })
        expect(post.mock.calls[0][1]).not.toHaveProperty('TENANT_IMAGE')
        expect(post.mock.calls[1][0]).toMatch(/\/DEFAULT_TENANT\/logos$/)
    })

    it('keeps unsaved changes and clears loading after a failed logo request', async () => {
        await mountPage()
        wrapper.vm.onFieldChange({ fieldName: 'TENANT_IMAGE', value: 'data:image/png;base64,new' })
        post.mockRejectedValueOnce(new Error('Logo write failed'))

        await expect(wrapper.vm.handleSubmit()).rejects.toThrow('Logo write failed')

        expect(wrapper.vm.loading).toBe(false)
        expect(wrapper.vm.touched).toBe(true)
        expect(mainStore(pinia).setInfo).not.toHaveBeenCalled()
        expect(replace).not.toHaveBeenCalled()
    })
})
