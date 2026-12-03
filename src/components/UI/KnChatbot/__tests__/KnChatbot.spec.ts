import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { shallowMount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createPinia, setActivePinia } from 'pinia'
import mainStore from '@/App.store'
import KnChatbot from '../KnChatbot.vue'
import KnChatSidePanel from '../KnChatSidePanel.vue'
import KnChatDatasetDialog from '../KnChatDatasetDialog.vue'

const { closePopOut } = vi.hoisted(() => ({ closePopOut: vi.fn() }))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('../usePopOut', () => ({ usePopOut: () => ({ supported: true, poppedOut: ref(true), pipBody: ref(null), open: vi.fn(), close: closePopOut }) }))
vi.mock('../useVoiceInput', () => ({ useVoiceInput: () => ({ listening: ref(false), toggleVoice: vi.fn() }) }))
vi.mock('../useChatbotPanel', () => ({
    useChatbotPanel: () => ({ showAlert: ref(true), minimizedToCard: ref(false), isMobile: ref(false), geometry: ref({}), panelStyle: ref({}), startDrag: vi.fn(), startResize: vi.fn(), closePanel: vi.fn(), toggleChatbot: vi.fn(), minimizeToCard: vi.fn(), restoreFromCard: vi.fn() })
}))
vi.mock('../useAiChat', () => ({
    useAiChat: () => ({
        confirmMode: ref(null),
        awaitingReply: ref(false),
        userMessage: ref(''),
        chat: ref([]),
        sideItems: ref([]),
        sidePanelVisible: ref(true),
        sidePanelWidth: ref(380),
        artifactNavigationTargetId: ref(''),
        artifactHighlightedItemIds: ref([]),
        businessModels: ref([{ id: 1, name: 'Sales', dataSourceLabel: 'Sales database' }]),
        selectedBm: ref({ id: 1, name: 'Sales', dataSourceLabel: 'Sales database' }),
        sessionReady: ref(true),
        sessionLoading: ref(false),
        sessionError: ref(false),
        unreadCount: ref(0),
        artifactTotal: ref(1),
        requestNewChat: vi.fn()
    })
}))

let wrapper: ReturnType<typeof shallowMount>
beforeEach(() => {
    vi.clearAllMocks()
    setActivePinia(createPinia())
    mainStore().user = { functionalities: ['DatasetManagement'] }
})
afterEach(() => wrapper?.unmount())

function openChat() {
    wrapper = shallowMount(KnChatbot, { global: { plugins: [createI18n({ legacy: false, locale: 'en', missingWarn: false, fallbackWarn: false, messages: { en: {} } })], stubs: { teleport: true } } })
}

describe('Chatbot dataset dialog wiring', () => {
    it('opens the dialog with the selected query and its business model datasource, returning from the pop-out', async () => {
        openChat()
        expect(wrapper.findComponent(KnChatSidePanel).props('canSaveDataset')).toBe(true)
        wrapper.findComponent(KnChatSidePanel).vm.$emit('save-query', 'SELECT * FROM sales')
        await wrapper.vm.$nextTick()
        expect(closePopOut).toHaveBeenCalledOnce()
        const dialog = wrapper.findComponent(KnChatDatasetDialog)
        expect(dialog.props()).toMatchObject({ query: 'SELECT * FROM sales', dataSourceLabel: 'Sales database' })
        dialog.vm.$emit('close')
        await wrapper.vm.$nextTick()
        expect(wrapper.findComponent(KnChatDatasetDialog).exists()).toBe(false)
    })

    it('does not open a dialog for users without the dataset creation permission', async () => {
        mainStore().user = { functionalities: [] }
        openChat()
        expect(wrapper.findComponent(KnChatSidePanel).props('canSaveDataset')).toBe(false)
        wrapper.findComponent(KnChatSidePanel).vm.$emit('save-query', 'SELECT * FROM sales')
        await wrapper.vm.$nextTick()
        expect(wrapper.findComponent(KnChatDatasetDialog).exists()).toBe(false)
        expect(closePopOut).not.toHaveBeenCalled()
    })
})
