import type { Connector, Plugin } from '../shared/api.ts'
import { LINK } from '../shared/link.ts'
import { ProviderError } from './provider.ts'

type Run = (args: string[], timeout?: number) => Promise<{ code: number | null; out: string; err: string }>
type Catalogue = { installed: Plugin[]; available: Plugin[] }
const str = (v: unknown, max = 400) => typeof v === 'string' ? v.slice(0, max) : ''
const web = (v: unknown) => /^https:\/\/[^\s"'<>]+$/.test(str(v)) ? str(v).replace(/\.git$/, '') : null
const ID = /^[\w][\w.-]*@[\w][\w.-]*$/
const NAME = /^[A-Za-z0-9][\w-]{0,59}$/
export const connectorAddress = (v: string) => { try { const u = new URL(v); return u.protocol === 'https:' && !u.username && !u.password && !/[{}\s]/.test(v) ? u.href : null } catch { return null } }

/** Best first: every word must be found, a name counts more than a description, and popular ones come before the rest. */
export function rank<T extends { name: string; description: string; installs?: number }>(list: T[], text: string): T[] {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean)
  return list.flatMap(p => {
    const name = p.name.toLowerCase(), about = p.description.toLowerCase(); if (!words.every(w => name.includes(w) || about.includes(w))) return []
    return [{ p, score: words.reduce((n, w) => n + (name === w ? 9 : name.startsWith(w) ? 6 : name.includes(w) ? 4 : 0), 0) + Math.log10(1 + (p.installs ?? 0)) }]
  }).sort((a, b) => b.score - a.score).map(x => x.p)
}

export function readCatalogue(out: string): Catalogue {
  const j = JSON.parse(out), installed: Plugin[] = (Array.isArray(j?.installed) ? j.installed : []).flatMap((p: any) => {
    const id = str(p?.id); if (!ID.test(id)) return []; const [name, from] = id.split('@') as [string, string]
    return [{ id, name, description: '', from, installs: 0, link: null, installed: true, enabled: p.enabled !== false, synced: from === 'synced' }]
  })
  const mine = new Map(installed.map(p => [p.id, p])), available: Plugin[] = (Array.isArray(j?.available) ? j.available : []).flatMap((p: any) => {
    // A plugin fetched by running a command of its own is left out: that needs a yes to the command, given in Claude Code.
    const id = str(p?.pluginId); if (!ID.test(id) || p.source?.source === 'command') return []
    const known = mine.get(id), description = str(p.description); if (known) known.description = description
    return [{ id, name: str(p.name, 100) || id.split('@')[0]!, description, from: str(p.marketplaceName, 100), installs: typeof p.installCount === 'number' ? p.installCount : 0, link: web(p.source?.url), installed: !!known, enabled: !!known?.enabled, synced: false }]
  })
  for (const p of installed) p.description ||= available.find(a => a.name === p.name)?.description ?? ''
  return { installed, available }
}

/** Services whose own address is known to answer Claude. The rest comes from the public registry. */
const KNOWN: [name: string, title: string, url: string, description: string][] = [
  ['link', 'Link', `${LINK}/mcp`, 'Several AIs and several people on one project, without stepping on each other.'],
  ['notion', 'Notion', 'https://mcp.notion.com/mcp', 'Search, read and write Notion pages and databases.'], ['linear', 'Linear', 'https://mcp.linear.app/mcp', 'Issues, projects and comments of Linear.'],
  ['figma', 'Figma', 'https://mcp.figma.com/mcp', 'Read Figma designs and turn them into code.'], ['canva', 'Canva', 'https://mcp.canva.com/mcp', 'Find, create and export Canva designs.'],
  ['atlassian', 'Atlassian', 'https://mcp.atlassian.com/v1/mcp', 'Jira issues and Confluence pages.'], ['stripe', 'Stripe', 'https://mcp.stripe.com', 'Payments, customers and documentation of Stripe.'],
  ['vercel', 'Vercel', 'https://mcp.vercel.com', 'Projects, deployments and logs of Vercel.'], ['supabase', 'Supabase', 'https://mcp.supabase.com/mcp', 'Databases and projects of Supabase.'],
  ['cloudflare', 'Cloudflare', 'https://mcp.cloudflare.com/mcp', 'Workers, storage and settings of Cloudflare.'], ['sentry', 'Sentry', 'https://mcp.sentry.dev/mcp', 'Errors and performance issues of your apps.'],
  ['hugging-face', 'Hugging Face', 'https://huggingface.co/mcp', 'Search models, datasets, papers and Spaces.'], ['context7', 'Context7', 'https://mcp.context7.com/mcp', 'Up-to-date documentation of programming libraries.'],
  ['microsoft-learn', 'Microsoft Learn', 'https://learn.microsoft.com/api/mcp', 'Official Microsoft documentation. No account needed.'], ['deepwiki', 'DeepWiki', 'https://mcp.deepwiki.com/mcp', 'Explains public GitHub repositories. No account needed.']
]
const REGISTRY = 'https://registry.modelcontextprotocol.io/v0/servers'

export function readRegistry(j: any): Connector[] {
  return (Array.isArray(j?.servers) ? j.servers : []).flatMap(({ server: s }: any) => {
    const r = (Array.isArray(s?.remotes) ? s.remotes : []).find((x: any) => x?.type === 'streamable-http' && !(x.headers ?? []).some((h: any) => h?.isRequired)), url = r && connectorAddress(str(r.url)), full = str(s?.name, 200)
    const name = full.split('/').at(-1)!.replace(/[^\w-]+/g, '-').replace(/^[-_]+/, '').slice(0, 60); if (!url || !NAME.test(name)) return []
    return [{ name, title: str(s.title, 80) || full, description: str(s.description), url, link: web(s.websiteUrl) ?? web(s.repository?.url), state: null, mine: false }]
  })
}
/** Reads the lines of `claude mcp list`: "name: address - state". */
export const readConnectors = (out: string): Connector[] => out.split(/\r?\n/).flatMap(l => {
  const m = /^(\S.*?): (.+) - ([^-]+)$/.exec(l.trim()); if (!m) return []
  const name = m[1]!, url = /https:\/\/\S+/.exec(m[2]!)?.[0] ?? '', mine = NAME.test(name)
  return [{ name, title: KNOWN.find(k => k[0] === name)?.[1] ?? name.replace(/^claude\.ai /, '').replace(/^plugin:([^:]+):.*/, '$1'), description: '', url, link: null, state: /connected/i.test(m[3]!) ? 'connected' : /auth/i.test(m[3]!) ? 'needs-auth' : 'failed', mine }]
})

export class Plugins {
  private kept: { at: number; list: Promise<Catalogue> } | null = null
  constructor(private run: Run, private get: typeof fetch = fetch) {}
  private async say(args: string[], timeout?: number) { const r = await this.run(args, timeout); if (r.code) throw new ProviderError('failed', (r.err || r.out).split('\n').filter(Boolean).slice(-3).join('\n').slice(0, 400)); return r.out }
  private catalogue() {
    if (!this.kept || Date.now() - this.kept.at > 600_000) { const list = this.say(['plugin', 'list', '--json', '--available'], 60_000).then(readCatalogue); this.kept = { at: Date.now(), list }; list.catch(() => { this.kept = null }) }
    return this.kept.list
  }
  async find(text: string) { const all = rank((await this.catalogue()).available, text); return { list: all.slice(0, 60), total: all.length } }
  async installed() { return (await this.catalogue()).installed }
  /** Gives back the plugin a change is about, or refuses. Nothing the page sends reaches the command unchecked. */
  async named(id: string) { const c = await this.catalogue(), p = c.installed.find(x => x.id === id) ?? c.available.find(x => x.id === id); if (!p) throw new Error('file-gone'); return p }
  async change(p: Plugin, what: 'install' | 'uninstall' | 'enable' | 'disable') { try { await this.say(['plugin', what, p.id, ...(what === 'install' ? ['-s', 'user'] : [])], 180_000) } finally { this.kept = null } }
  async official() { try { await this.say(['plugin', 'marketplace', 'add', 'anthropics/claude-plugins-official'], 180_000) } finally { this.kept = null } }

  async connectors() { return readConnectors(await this.say(['mcp', 'list'], 60_000)) }
  async findConnectors(text: string): Promise<Connector[]> {
    const near = rank(KNOWN.map(([name, title, url, description]) => ({ name, title, url, description, link: null, state: null, mine: false }) satisfies Connector), text); if (!text.trim()) return KNOWN.map(k => near.find(n => n.name === k[0])!)
    const r = await this.get(`${REGISTRY}?${new URLSearchParams({ search: text.trim().slice(0, 80), limit: '50', version: 'latest' })}`, { signal: AbortSignal.timeout(12_000) }).then(x => x.ok ? x.json() : null, () => null)
    if (!r && !near.length) throw new Error('registry-offline')
    const seen = new Set<string>(); return [...near, ...readRegistry(r)].filter(c => !seen.has(c.url) && !!seen.add(c.url)).slice(0, 40)
  }
  async add(name: string, url: string) { const at = connectorAddress(url); if (!NAME.test(name) || !at) throw new Error('invalid:connector'); await this.say(['mcp', 'add', '--transport', 'http', '-s', 'user', name, at]) }
  async remove(name: string) { if (!NAME.test(name)) throw new Error('invalid:connector'); await this.say(['mcp', 'remove', '-s', 'user', name]) }
}
