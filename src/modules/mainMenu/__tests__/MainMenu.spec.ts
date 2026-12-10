import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { shallowMount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import flushPromises from 'flush-promises'
import mainStore from '@/App.store'
import Home from '@/views/Home.vue'
import MainMenu from '../MainMenu.vue'

vi.mock('@/idb', () => ({ indexedDB: {} }))
vi.mock('@/helpers/commons/authHelper', () => ({ default: { logout: vi.fn() } }))
vi.mock('@/modules/mainMenu/dialogs/InfoDialog.vue', () => ({ default: {} }))
vi.mock('@/modules/mainMenu/dialogs/AccountDialog.vue', () => ({ default: {} }))
vi.mock('@/modules/mainMenu/dialogs/LanguageDialog/LanguageDialog.vue', () => ({ default: {} }))
vi.mock('@/modules/mainMenu/dialogs/LicenseDialog/LicenseDialog.vue', () => ({ default: {} }))
vi.mock('@/modules/mainMenu/dialogs/NewsDialog/NewsDialog.vue', () => ({ default: {} }))
vi.mock('@/modules/mainMenu/dialogs/RoleDialog.vue', () => ({ default: {} }))
vi.mock('@/modules/mainMenu/dialogs/DownloadsDialog/DownloadsDialog.vue', () => ({ default: {} }))
vi.mock('@/modules/mainMenu/MainMenuItem.vue', () => ({ default: {} }))
vi.mock('@/modules/mainMenu/MainMenuAdmin.vue', () => ({ default: {} }))
vi.mock('@/modules/mainMenu/MainMenuTieredMenu.vue', () => ({ default: {} }))
vi.mock('@/modules/mainMenu/AdvancedMenuItem.vue', () => ({ default: {} }))
vi.mock('@/modules/mainMenu/AdvancedMainMenuHelper', () => ({ normalizeExternalUrl: (url: string) => url }))
vi.mock('@/components/UI/KnChatbot/KnChatbot.vue', () => ({ default: {} }))
vi.mock('/images/commons/logo_knowage_white.svg', () => ({ default: 'logo.svg' }))

const customHome = { label: 'Custom home', url: '/custom-home.html', roles: ['analyst'], prog: 1 }

function menuResponse(items: typeof customHome[] = []) {
    return {
        data: {
            technicalUserFunctionalities: [],
            allowedUserFunctionalities: [],
            commonUserFunctionalities: [],
            dynamicUserFunctionalities: items
        }
    }
}

describe('menu-driven homepage initialization', () => {
    let pinia: ReturnType<typeof createPinia>
    let store: ReturnType<typeof mainStore>
    let wrapper: ReturnType<typeof shallowMount>
    let menu: any
    let get: ReturnType<typeof vi.fn>

    function mountHome() {
        return shallowMount(Home, {
            global: {
                plugins: [pinia],
                mocks: {
                    $t: (key: string) => key,
                    $router: { push: vi.fn(), replace: vi.fn().mockResolvedValue(undefined) }
                }
            }
        })
    }

    beforeEach(() => {
        localStorage.clear()
        pinia = createPinia()
        setActivePinia(pinia)
        store = mainStore()
        store.setUser({ userId: 'alice', organization: 'test', sessionRole: 'analyst', roles: ['analyst'] })
        get = vi.fn()
        menu = {
            ...(MainMenu as any).methods,
            user: store.user,
            locale: 'en_US',
            commonUserFunctionalities: [],
            $http: { get },
            $i18n: { fallbackLocale: 'en-US' },
            setHomePage: store.setHomePage,
            setLoading: store.setLoading,
            setConditionedVisibility: vi.fn(),
            updateNewsAndDownload: vi.fn(),
            getDimensions: vi.fn(),
            logout: vi.fn()
        }
        wrapper = mountHome()
    })

    afterEach(() => {
        wrapper.unmount()
        window.removeEventListener('resize', menu.getDimensions)
        localStorage.clear()
    })

    it.each([{ items: [] }, { items: [customHome] }])('hides the fallback until a delayed menu resolves: %j', async ({ items }) => {
        store.setHomePage({})
        await nextTick()
        expect(wrapper.find('.homeContainer').exists()).toBe(true)

        let finishRequest!: (response: ReturnType<typeof menuResponse>) => void
        get.mockReturnValue(new Promise((resolve) => (finishRequest = resolve)))
        const loading = menu.loadMenu()
        await nextTick()

        expect(wrapper.find('.homeContainer').exists()).toBe(false)
        expect(store.homePage.loading).toBe(true)

        finishRequest(menuResponse(items))
        await loading
        await nextTick()

        expect(store.homePage.loading).toBe(false)
        expect(wrapper.find('.homeContainer').exists()).toBe(items.length === 0)
        expect(wrapper.find('iframe').exists()).toBe(items.length > 0)
        if (items.length) expect(wrapper.get('iframe').attributes('src')).toBe(customHome.url)
    })

    it('keeps the homepage pending and awaits the menu retry', async () => {
        let finishRetry!: (response: ReturnType<typeof menuResponse>) => void
        get.mockRejectedValueOnce(new Error('temporary error')).mockReturnValueOnce(new Promise((resolve) => (finishRetry = resolve)))
        const completed = vi.fn()
        const loading = menu.loadMenu().then(completed)
        await flushPromises()

        expect(get).toHaveBeenCalledTimes(2)
        expect(completed).not.toHaveBeenCalled()
        expect(store.homePage.loading).toBe(true)
        expect(wrapper.find('.homeContainer').exists()).toBe(false)

        finishRetry(menuResponse())
        await loading
        await nextTick()

        expect(wrapper.find('.homeContainer').exists()).toBe(true)
        expect(store.loading).toBe(0)
    })

    it('does not show the fallback when both menu requests fail', async () => {
        get.mockRejectedValue(new Error('menu unavailable'))

        await menu.loadMenu()
        await nextTick()

        expect(menu.logout).toHaveBeenCalledTimes(1)
        expect(store.homePage.loading).toBe(true)
        expect(wrapper.find('.homeContainer').exists()).toBe(false)
        expect(store.loading).toBe(0)
    })

    it('resolves an already loaded homepage when Home mounts again', () => {
        wrapper.unmount()
        store.setHomePage(customHome)

        wrapper = mountHome()

        expect(wrapper.get('iframe').attributes('src')).toBe(customHome.url)
        expect(wrapper.find('.homeContainer').exists()).toBe(false)
    })

    it('invalidates the previous homepage when the session role changes', async () => {
        store.setHomePage({})
        await nextTick()
        expect(wrapper.find('.homeContainer').exists()).toBe(true)

        store.setUser({ userId: 'alice', organization: 'test', sessionRole: 'other-role', roles: ['analyst', 'other-role'] })
        await nextTick()

        expect(store.homePage.loading).toBe(true)
        expect(wrapper.find('.homeContainer').exists()).toBe(false)
    })

    it('skips empty folder targets when choosing a custom homepage', () => {
        expect(menu.findHomePage([{ label: 'Folder', to: null, url: null, items: [customHome] }])).toBe(customHome)
    })
})
