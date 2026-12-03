import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import axios from 'axios'
import mainStore from '@/App.store'
import { useAiChat } from '../useAiChat'

vi.mock('axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }))

let wrapper: ReturnType<typeof mount>
let controller: ReturnType<typeof useAiChat>

beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setActivePinia(createPinia())
    mainStore().setConfigurations({ 'KNOWAGE.AI.URL': 'https://ai.example.test' })
    vi.mocked(axios.get).mockResolvedValue({ data: [{ id: 1, name: 'Sales', isForAi: true }] })
    vi.mocked(axios.post).mockResolvedValue({ data: {} })
})

afterEach(() => {
    wrapper?.unmount()
    vi.useRealTimers()
    vi.unstubAllGlobals()
})

async function receiveArtifacts(blocks: unknown[]) {
    const events = blocks.map((block) => ({ author: 'eng_gpt_data_controller', content: { parts: [{ text: JSON.stringify(block) }] } }))
    events.push({ author: 'knowage_assistant', content: { parts: [{ text: 'Done' }] } })
    const data = events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join('')
    const read = vi.fn().mockResolvedValueOnce({ done: false, value: new TextEncoder().encode(data) }).mockResolvedValue({ done: true })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, body: { getReader: () => ({ read }) } }))
    wrapper = mount(
        defineComponent({
            setup() {
                controller = useAiChat(ref(false), ref(false))
                return () => null
            }
        })
    )
    await flushPromises()
    await controller.initSession()
    controller.userMessage.value = 'Show sales'
    await controller.sendMessage()
    return controller.chat.value[controller.chat.value.length - 1]
}

describe('Chatbot artifacts', () => {
    it('discards Python code from the stream, counters and artifact navigation', async () => {
        const message = await receiveArtifacts([{ type: 'python_code', code: 'print(1)' }])
        expect(message.isError).not.toBe(true)
        expect(controller.sideItems.value).toEqual([])
        expect(controller.artifactTotal.value).toBe(0)
        expect(controller.artifactCountForMessage(message)).toBe(0)
        await controller.openArtifactsForMessage(message)
        expect(controller.sidePanelVisible.value).toBe(false)
        expect(controller.artifactNavigationTargetId.value).toBe('')
    })

    it('preserves SQL, CSV and PNG artifacts while excluding Python from mixed replies', async () => {
        const message = await receiveArtifacts([
            { type: 'python_code', code: 'print(1)' },
            { type: 'sql_query', query: 'SELECT * FROM sales' },
            {
                type: 'artifacts',
                files: [
                    { name: 'sales.csv', path: 'sales.csv', ext: 'csv', title: 'Sales', description: '' },
                    { name: 'sales.png', path: 'sales.png', ext: 'png', title: 'Chart', description: '' }
                ]
            }
        ])
        expect(message.isError).not.toBe(true)
        expect(controller.sideItems.value.map((item) => item.type)).toEqual(['sql_query', 'artifacts'])
        expect(controller.artifactTotal.value).toBe(3)
        expect(controller.artifactCountForMessage(message)).toBe(3)
        await controller.openArtifactsForMessage(message)
        expect(controller.sidePanelVisible.value).toBe(true)
        expect(controller.artifactNavigationTargetId.value).toBe(controller.sideItems.value[0].id)
        expect(controller.artifactHighlightedItemIds.value).toEqual(controller.sideItems.value.map((item) => item.id))
    })
})
