// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createServer as createHttpServer } from 'node:http'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import { createServer as createViteServer } from 'vite'
import viteConfig from '../../../../vite.config.mjs'
import { resolveAiRequestUrl } from '../aiUrlHelper'

const target = 'https://ai.example.test/enggptdata'
const proxyKey = '^/knowage-ai(?:/|$)'

beforeEach(() => {
    vi.stubEnv('DEV', true)
    vi.stubEnv('VITE_AI_PROXY_TARGET', target)
})
afterEach(() => vi.unstubAllEnvs())

function getProxyConfig(command = 'serve') {
    return viteConfig({ command, mode: 'development' }).server.proxy
}

describe('Local AI request routing', () => {
    it('uses the same-origin proxy only for the configured local target', () => {
        expect(resolveAiRequestUrl(target)).toBe('/knowage-ai')
        expect(resolveAiRequestUrl(target + '/')).toBe('/knowage-ai')
        vi.stubEnv('VITE_AI_PROXY_TARGET', target + '/')
        expect(resolveAiRequestUrl(target)).toBe('/knowage-ai')
    })

    it.each(['', 'demo', 'https://other.example.test/ai', '/existing-ai-proxy'])('preserves %s instead of routing it to a different engine', (url) => {
        expect(resolveAiRequestUrl(url)).toBe(url)
    })

    it('preserves production requests even when a local target is configured', () => {
        vi.stubEnv('DEV', false)
        expect(resolveAiRequestUrl(target)).toBe(target)
        expect(getProxyConfig('build')[proxyKey]).toBeUndefined()
    })

    it('preserves direct requests and omits the proxy when no local target is set', () => {
        vi.stubEnv('VITE_AI_PROXY_TARGET', '')
        expect(resolveAiRequestUrl(target)).toBe(target)
        expect(getProxyConfig()[proxyKey]).toBeUndefined()
    })

    it('preserves the upstream base path and request suffix without matching unrelated routes', () => {
        const proxy = getProxyConfig()[proxyKey]
        expect(proxy.target).toBe(target)
        expect(proxy.changeOrigin).toBe(true)
        expect(proxy.rewrite('/knowage-ai/apps/agent/sessions/123')).toBe('/apps/agent/sessions/123')
        expect(proxy.rewrite('/knowage-ai/last_update?check=1')).toBe('/last_update?check=1')
        expect(new RegExp(proxyKey).test('/knowage-ai-other/last_update')).toBe(false)
    })

    it('forwards JSON requests, authentication headers and SSE chunks through the actual Vite proxy', async () => {
        const received: { path?: string; authorization?: string; body: string }[] = []
        let finishStream: (() => void) | undefined
        let streamFinished = false
        const upstream = createHttpServer((request, response) => {
            let body = ''
            request.on('data', (chunk) => (body += chunk))
            request.on('end', () => {
                received.push({ path: request.url, authorization: request.headers['x-kn-authorization'] as string | undefined, body })
                if (request.url === '/enggptdata/run_sse') {
                    response.writeHead(200, { 'Content-Type': 'text/event-stream' })
                    response.write('data: first\n\n')
                    finishStream = () => {
                        streamFinished = true
                        response.end('data: final\n\n')
                    }
                } else {
                    response.writeHead(200, { 'Content-Type': 'application/json' })
                    response.end(JSON.stringify({ status: 'Loaded' }))
                }
            })
        })
        upstream.listen(0, '127.0.0.1')
        await once(upstream, 'listening')
        vi.stubEnv('VITE_AI_PROXY_TARGET', `http://127.0.0.1:${(upstream.address() as AddressInfo).port}/enggptdata`)
        const vite = await createViteServer({ configFile: false, publicDir: false, server: { middlewareMode: true, hmr: false, watch: null, proxy: getProxyConfig() }, optimizeDeps: { noDiscovery: true } })
        const local = createHttpServer(vite.middlewares)
        local.listen(0, '127.0.0.1')
        await once(local, 'listening')
        const baseUrl = `http://127.0.0.1:${(local.address() as AddressInfo).port}`

        try {
            const response = await fetch(baseUrl + '/knowage-ai/last_update', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Kn-Authorization': 'Bearer test-token' }, body: '{"tenant":"test"}' })
            expect(response.status).toBe(200)
            expect(await response.json()).toEqual({ status: 'Loaded' })
            expect(received[0]).toEqual({ path: '/enggptdata/last_update', authorization: 'Bearer test-token', body: '{"tenant":"test"}' })

            const streaming = await fetch(baseUrl + '/knowage-ai/run_sse', { method: 'POST', body: '{}' })
            const reader = streaming.body!.getReader()
            const first = await reader.read()
            expect(new TextDecoder().decode(first.value)).toBe('data: first\n\n')
            expect(streamFinished).toBe(false)
            finishStream!()
            let remaining = ''
            while (true) {
                const chunk = await reader.read()
                if (chunk.done) break
                remaining += new TextDecoder().decode(chunk.value)
            }
            expect(remaining).toBe('data: final\n\n')
            expect(received[1].path).toBe('/enggptdata/run_sse')
        } finally {
            if (!streamFinished) finishStream?.()
            await vite.close()
            local.closeAllConnections()
            upstream.closeAllConnections()
            await Promise.all([new Promise<void>((resolve) => local.close(() => resolve())), new Promise<void>((resolve) => upstream.close(() => resolve()))])
        }
    }, 15000)
})
