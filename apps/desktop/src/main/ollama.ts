import { modelFromOllama, type Model } from '@nexus/core'
import { ProviderError, withFiles, type Provider } from './provider.ts'

export function ollama(url: () => string): Provider {
  const call = async (path: string, init?: RequestInit) => {
    let r: Response
    try { r = await fetch(url().replace(/\/+$/, '') + path, { redirect: 'error', ...init }) } catch (e) { if ((e as Error).name === 'AbortError') throw e; throw new ProviderError('unreachable', url()) }
    if (!r.ok) throw new ProviderError('failed', await r.text().then(t => { try { return JSON.parse(t).error ?? t } catch { return t } }).then(t => String(t).slice(0, 400)))
    return r
  }
  const models = async (): Promise<Model[]> => {
    const { models: list = [] } = await (await call('/api/tags', { signal: AbortSignal.timeout(3000) })).json() as { models?: { name: string; size: number; capabilities?: string[] }[] }
    return list.filter(m => !/embed/i.test(m.name)).map(modelFromOllama)
  }
  return {
    id: 'ollama', models,
    async status() {
      const base = { id: 'ollama' as const, version: null }
      try { const v = await (await call('/api/version', { signal: AbortSignal.timeout(3000) })).json() as { version?: string }; return { ...base, state: 'ready', version: v.version ?? null, detail: '' } }
      catch (e) { return { ...base, state: 'missing', detail: e instanceof ProviderError ? e.detail : String(e) } }
    },
    async chat(r) {
      const turns = [...r.history, r.message].map(t => ({ role: t.role, content: withFiles(t), ...(t.attachments.some(a => a.kind === 'image') ? { images: t.attachments.filter(a => a.kind === 'image').map(a => a.data) } : {}) }))
      try {
        const res = await call('/api/chat', { method: 'POST', signal: r.signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: r.model, stream: true, messages: [{ role: 'system', content: r.system }, ...turns] }) })
        const text = new TextDecoder(); let rest = '', ended = false
        const take = (line: string) => { if (!line.trim()) return; const e = JSON.parse(line); if (e.error) throw new ProviderError('failed', String(e.error)); if (e.message?.content) r.onText(e.message.content); ended ||= !!e.done }
        for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) { rest += text.decode(chunk, { stream: true }); const lines = rest.split('\n'); rest = lines.pop()!; lines.forEach(take) }
        take(rest); if (!ended) throw new ProviderError('failed', 'The answer was cut off.')
      } catch (e) { if (r.signal.aborted) return; throw e instanceof ProviderError ? e : new ProviderError('failed', String(e)) }
    }
  }
}
