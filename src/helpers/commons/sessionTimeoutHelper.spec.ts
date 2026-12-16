import { afterEach, describe, expect, it, vi } from 'vitest'
import authHelper from './authHelper'
import sessionTimeoutHelper from './sessionTimeoutHelper'

vi.mock('quasar', () => ({ Notify: { create: vi.fn() } }))
vi.mock('@/App.i18n', () => ({ default: {} }))
vi.mock('@/axios.js', () => ({ default: {} }))
vi.mock('@/helpers/commons/authHelper', () => ({ default: { logout: vi.fn() } }))
vi.mock('@/App.routes', async () => {
    const { createMemoryHistory } = await import('vue-router')
    return { default: { options: { history: createMemoryHistory('/knowage-vue/') } } }
})

describe('session timeout redirect', () => {
    const originalUrl = window.location.href

    afterEach(() => {
        sessionTimeoutHelper.stop()
        vi.useRealTimers()
        vi.clearAllMocks()
        localStorage.clear()
        window.history.replaceState(null, '', originalUrl)
    })

    it.each([
        ['/knowage-vue/log-management', '/log-management'],
        ['/knowage-vue/document-browser/42?menu=false#details', '/document-browser/42?menu=false#details'],
        ['/knowage-vue', '/']
    ])('passes %s to logout as the router-relative path %s', (url, redirect) => {
        vi.useFakeTimers()
        window.history.replaceState(null, '', url)
        localStorage.setItem('lastResponseTimestamp', String(Date.now()))

        sessionTimeoutHelper.start({ 'KNOWAGE.SESSION_TIMEOUT': 30000 })
        vi.advanceTimersByTime(30000)

        expect(authHelper.logout).toHaveBeenCalledExactlyOnceWith(false, 'sessionExpired', redirect)
    })
})
