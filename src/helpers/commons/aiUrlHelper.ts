export function resolveAiRequestUrl(configuredUrl: string): string {
    const target = import.meta.env.VITE_AI_PROXY_TARGET
    if (!import.meta.env.DEV || !target || !configuredUrl || configuredUrl === 'demo') return configuredUrl

    const normalize = (url: string) => url.replace(/\/+$/, '')
    return normalize(configuredUrl) === normalize(target) ? '/knowage-ai' : configuredUrl
}
