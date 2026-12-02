import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import axios from 'axios'
import mainStore from '@/App.store'
import { useAiEngineStatus } from '@/modules/managers/aiManagement/useAiEngineStatus'
import { useAiChat } from '@/components/UI/KnChatbot/useAiChat'

vi.mock('axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }))

const target = 'https://ai.example.test/enggptdata'
let wrapper: ReturnType<typeof mount>

beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    vi.stubEnv('DEV', true)
    vi.stubEnv('VITE_AI_PROXY_TARGET', target)
    setActivePinia(createPinia())
    mainStore().setConfigurations({ 'KNOWAGE.AI.URL': target })
    mainStore().setEnterprise(true, true)
    mainStore().user = { userId: 'test-user', organization: 'test-tenant', defaultRole: 'test-role' }
    vi.mocked(axios.get).mockImplementation(async (url) => ({
        data: url.includes('/folders') ? { root: [{ children: [{ label: 'ai', key: 'ai-folder' }] }] } : [{ id: 1, name: 'Sales', isForAi: true }]
    }))
    vi.mocked(axios.post).mockResolvedValue({ data: { status: 'Loaded', data: {} } })
})

afterEach(() => {
    wrapper?.unmount()
    vi.useRealTimers()
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
})

describe('AI proxy consumers', () => {
    it('proxies engine status and synchronization while displaying the original configured URL', async () => {
        let controller!: ReturnType<typeof useAiEngineStatus>
        wrapper = mount(defineComponent({ setup: () => { controller = useAiEngineStatus(); return () => null } }))
        await flushPromises()
        expect(controller.aiUrl.value).toBe(target)
        expect(axios.post).toHaveBeenCalledWith('/knowage-ai/last_update', expect.any(Object))
        expect(axios.post).toHaveBeenCalledWith('/knowage-ai/bm_sync_status', expect.any(Object))
        await controller.syncBusinessModels([1])
        await controller.syncKnowledgeBase()
        expect(axios.post).toHaveBeenCalledWith('/knowage-ai/register_metadata_knowage', expect.objectContaining({ businessModelIds: [1] }))
        expect(axios.post).toHaveBeenCalledWith('/knowage-ai/load_data', expect.objectContaining({ urlExcel: { key: 'ai-folder', selectedFilesNames: ['ai.xlsx'] } }))
    })

    it('proxies both session creation and the chatbot SSE request', async () => {
        const fetchMock = vi.fn().mockResolvedValue({ ok: true, body: { getReader: () => ({ read: vi.fn().mockResolvedValue({ done: true }) }) } })
        vi.stubGlobal('fetch', fetchMock)
        let controller!: ReturnType<typeof useAiChat>
        wrapper = mount(defineComponent({ setup: () => { controller = useAiChat(ref(false), ref(false)); return () => null } }))
        await flushPromises()
        await controller.initSession()
        expect(controller.sessionReady.value).toBe(true)
        expect(axios.post).toHaveBeenCalledWith(expect.stringMatching(/^\/knowage-ai\/apps\/eng_gpt_data_agent\/users\/test-user\/sessions\//), expect.objectContaining({ model_ids: ['Sales'] }))
        controller.userMessage.value = 'Show sales'
        await controller.sendMessage()
        expect(fetchMock).toHaveBeenCalledWith('/knowage-ai/run_sse', expect.objectContaining({ method: 'POST' }))
    })
})
