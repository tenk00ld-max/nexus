import { okWears, ASKS, BUILT_IN_THEMES, CONCISE, DEFAULT_PERSONALITY, EFFORTS, MODES, NEXUS_THEME, parseTheme, PERSONALITY_OPTIONS, PRIORITIES, SPLITS, type Personality } from '@nexus/core'
import { QUICK, type Settings } from '../shared/api.ts'

export const defaults = (language: 'fr' | 'en'): Settings => ({
  language, theme: NEXUS_THEME, themes: BUILT_IN_THEMES, person: { name: '', photo: null }, personalities: [DEFAULT_PERSONALITY], personalityId: 'default',
  router: { enabled: true, priority: 'balanced', blocked: [], fallback: null }, modelEdits: {}, promptOp: { mode: 'balanced', engine: 'claude', localModel: null },
  integrations: { 'claude-code': true, ollama: true }, ollamaUrl: 'http://127.0.0.1:11434', claudePath: null, checkUpdates: true, claude: { skills: false, connectors: false, allowed: [] },
  concise: 'off', asks: 'auto', effort: 'auto', split: 'auto', web: true, access: true, memory: true,
  buddy: { enabled: true, player: '', skin: null, height: 96, sleepAfter: 90, talks: true, desktop: true, tells: true, wears: {} }, quick: QUICK[0]
})
const need = (ok: unknown, what: string) => { if (!ok) throw new Error(`invalid:${what}`) }
const text = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max
const idOrNull = (v: unknown) => v === null || text(v, 200)

/** Stored settings may come from an older version: fill in what it did not know. */
export function revive(s: Settings): Settings {
  const safe = (t: unknown) => { try { return parseTheme(t) } catch { return NEXUS_THEME } }, themes = s.themes.map(safe)
  return { ...s, buddy: { ...s.buddy, talks: s.buddy.talks ?? true, desktop: s.buddy.desktop ?? true, tells: s.buddy.tells ?? true, wears: okWears(s.buddy.wears) ? s.buddy.wears : {} }, theme: safe(s.theme), themes: [...themes, ...BUILT_IN_THEMES.filter(b => s.themes.some(t => !('backdrop' in t)) && !themes.some(t => t.name === b.name))] }
}

/** Everything the window sends is checked here before it is stored or used. */
export function checkPatch(p: Partial<Settings>): Partial<Settings> {
  const out: Partial<Settings> = {}
  for (const k of Object.keys(p) as (keyof Settings)[]) switch (k) {
    case 'language': need(p.language === 'fr' || p.language === 'en', k); out.language = p.language; break
    case 'theme': out.theme = parseTheme(p.theme); break
    case 'themes': need(Array.isArray(p.themes) && p.themes.length <= 60, k); out.themes = p.themes!.map(parseTheme); break
    case 'person': { const v = p.person!; need(text(v?.name, 80) && (v.photo === null || (text(v.photo, 3_000_000) && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(v.photo))), k); out.person = { name: v.name, photo: v.photo }; break }
    case 'personalities': need(Array.isArray(p.personalities) && p.personalities.length > 0 && p.personalities.length <= 50 && p.personalities.every(okPersonality), k); out.personalities = p.personalities; break
    case 'personalityId': need(text(p.personalityId, 100), k); out.personalityId = p.personalityId; break
    case 'router': { const r = p.router!; need(typeof r?.enabled === 'boolean' && PRIORITIES.includes(r.priority) && Array.isArray(r.blocked) && r.blocked.every(b => text(b, 200)) && idOrNull(r.fallback), k); out.router = r; break }
    case 'modelEdits': need(p.modelEdits && Object.values(p.modelEdits).every(e => Object.entries(e).every(([f, v]) => ['quality', 'speed', 'cost'].includes(f) && typeof v === 'number' && v >= 0 && v <= 5)), k); out.modelEdits = p.modelEdits; break
    case 'promptOp': { const o = p.promptOp!; need(MODES.includes(o?.mode) && ['claude', 'rules', 'templates', 'ollama'].includes(o.engine) && idOrNull(o.localModel), k); out.promptOp = o; break }
    case 'integrations': need(typeof p.integrations?.['claude-code'] === 'boolean' && typeof p.integrations.ollama === 'boolean', k); out.integrations = p.integrations; break
    case 'ollamaUrl': need(text(p.ollamaUrl, 200) && URL.canParse(p.ollamaUrl) && /^https?:$/.test(new URL(p.ollamaUrl).protocol), k); out.ollamaUrl = p.ollamaUrl; break
    case 'effort': need(p.effort === 'auto' || EFFORTS.includes(p.effort!), k); out.effort = p.effort; break
    case 'split': need(SPLITS.includes(p.split!), k); out.split = p.split; break
    case 'web': need(typeof p.web === 'boolean', k); out.web = p.web; break
    case 'access': need(typeof p.access === 'boolean', k); out.access = p.access; break
    case 'memory': need(typeof p.memory === 'boolean', k); out.memory = p.memory; break
    case 'quick': need((QUICK as readonly unknown[]).includes(p.quick), k); out.quick = p.quick; break
    case 'concise': need(CONCISE.includes(p.concise!), k); out.concise = p.concise; break
    case 'asks': need(ASKS.includes(p.asks!), k); out.asks = p.asks; break
    case 'checkUpdates': need(typeof p.checkUpdates === 'boolean', k); out.checkUpdates = p.checkUpdates; break
    case 'claude': { const c = p.claude!; need(typeof c?.skills === 'boolean' && typeof c.connectors === 'boolean' && Array.isArray(c.allowed) && c.allowed.length <= 200 && c.allowed.every(a => text(a, 200) && /^[^,()]+$/.test(a)), k); out.claude = { skills: c.skills, connectors: c.connectors, allowed: c.allowed }; break }
    case 'buddy': { const b = p.buddy!; need(typeof b?.enabled === 'boolean' && typeof b.talks === 'boolean' && typeof b.desktop === 'boolean' && typeof b.tells === 'boolean' && okWears(b.wears) && text(b.player, 16) && (b.skin === null || (text(b.skin, 400_000) && /^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(b.skin))) && b.height >= 60 && b.height <= 200 && b.sleepAfter >= 15 && b.sleepAfter <= 3600, k); out.buddy = b; break }
    default: need(false, k) // claudePath included: only the system's file picker may choose a program
  }
  return out
}
const okPersonality = (p: Personality) => text(p?.id, 100) && text(p.name, 60) && Array.isArray(p.rules) && p.rules.length <= 50 && p.rules.every(r => text(r, 1000)) &&
  (Object.keys(PERSONALITY_OPTIONS) as (keyof typeof PERSONALITY_OPTIONS)[]).every(k => (PERSONALITY_OPTIONS[k] as readonly string[]).includes(p[k]))
