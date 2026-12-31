import { create } from 'zustand'
import type { AccessAsk, Attachment, Category, Conversation, Message, PlanUsage, Project, ProviderStatus, RemoteApi, Settings, UpdateState } from '../../shared/api.ts'
import type { Mood } from '@nexus/buddy'
import type { Model, Progress } from '@nexus/core'

declare global { interface Window { nexus: RemoteApi } }
export const api = window.nexus
export type View = 'workspace' | 'agents' | 'brain' | 'emerald' | 'projects' | 'claude' | 'integrations' | 'link' | 'settings' | 'month'
export interface Draft { text: string; attachments: Attachment[]; original: string | null; spoken?: boolean }
const EMPTY: Draft = { text: '', attachments: [], original: null }

interface State {
  ready: boolean; view: View; settings: Settings; models: Model[]; status: ProviderStatus[] | null; usage: PlanUsage[]
  conversations: Conversation[]; categories: Category[]; projects: Project[]; active: string | null; projectId: string | null; messages: Message[]
  /** One unsent message per conversation; '' is the new one. */
  drafts: Record<string, Draft>; pickedModel: string | null; notice: string | null; update: UpdateState | null
  /** The list of conversations is open. */
  history: boolean
  /** The black hole is shown even where it is switched off: the hidden scene needs it. */
  summon?: boolean
  /** The Ctrl+K search is open. */
  palette?: boolean
  /** The next conversation, or the open one, is never listed and goes when it is left. */
  temporary: boolean
  /** A page Claude made, shown over everything. */
  preview: { html: string; name: string } | null
  /** What Claude waits to be allowed. */
  asks: AccessAsk[]
  /** Sent while the AI works and not read yet, by conversation. */
  queued: Record<string, string[]>
  /** What the buddy acts out. */
  mood: Mood
  /** The buddy is out on the desktop. */
  away: boolean
  /** It stands on a page of the month: there is only one of it. */
  posing?: boolean
  progress: Progress | null
  /** Items just earned, shown once. */
  gained: string[]
  /** The page of the settings to open. */
  tab?: 'general' | 'buddy'
  /** The month to look back on. */
  month?: string
}
export const useNexus = create<State>(() => ({ ready: false, view: 'workspace', settings: null as unknown as Settings, models: [], status: null, usage: [], conversations: [], categories: [], projects: [], active: null, projectId: null, messages: [], drafts: {}, pickedModel: null, notice: null, update: null, history: localStorage.folded !== '1' && innerWidth > 900, temporary: false, preview: null, asks: [], queued: {}, mood: 'free', away: false, progress: null, gained: [] }))
useNexus.subscribe((s, was) => { if (s.history !== was.history) localStorage.folded = s.history ? '0' : '1' })
const { setState: set, getState: get } = useNexus

export const fail = (e: unknown) => set({ notice: (e as Error).message })
export const attempt = async <T>(p: Promise<T>): Promise<T | undefined> => { try { return await p } catch (e) { fail(e); return undefined } }
export const useDraft = () => useNexus(s => s.drafts[s.active ?? ''] ?? EMPTY)
export const setDraft = (d: Partial<Draft>, id = get().active ?? '') => set(s => ({ drafts: { ...s.drafts, [id]: { ...EMPTY, ...s.drafts[id], ...d } } }))

export async function refreshAIs() { set({ status: null }); const [status, models] = await Promise.all([api.status(), api.models()]); set({ status, models }) }
let later = 0, kept: Settings['theme'] | null = null
export async function save(patch: Partial<Omit<Settings, 'claudePath'>>) {
  const before = get().settings; set({ settings: { ...before, ...patch } }) // the change shows at once
  if (patch.theme && Object.keys(patch).length === 1) { // a slider moves many times a second: only where it stops is written down
    clearTimeout(later); later = window.setTimeout(() => { api.saveSettings({ theme: get().settings.theme }).then(() => { kept = get().settings.theme }, e => { if (kept) set(s => ({ settings: { ...s.settings, theme: kept! } })); fail(e) }) }, 160); return
  }
  try { await api.saveSettings(patch) } catch (e) { set({ settings: before }); fail(e); return }
  if (patch.integrations || patch.ollamaUrl) void refreshAIs(); else if (patch.modelEdits) set({ models: await api.models() })
}
export async function load() {
  const [settings, conversations, categories, projects] = await Promise.all([api.settings(), api.conversations(), api.categories(), api.projects()])
  kept = settings.theme; set({ settings, conversations, categories, projects, ready: true, asks: await api.asks(), progress: await api.progress(), update: await api.updateState() }); void refreshAIs()
}
/** The plan as Claude Code names it, with a capital. */
export const planName = (plan: string) => plan[0]!.toUpperCase() + plan.slice(1)

export async function open(id: string | null, projectId: string | null = null, temporary = false) {
  const was = get(); if (was.temporary && was.active && was.active !== id) void api.deleteConversation(was.active).catch(() => {})
  set({ temporary, active: id, view: 'workspace', messages: [], projectId: id && !temporary ? get().conversations.find(c => c.id === id)?.projectId ?? null : projectId })
  if (id) { const messages = await api.messages(id); if (get().active === id) set({ messages }) }
}
export async function send() {
  const { active, drafts, projectId, pickedModel, temporary } = get(), d = drafts[active ?? ''] ?? EMPTY; if (!d.text.trim() && !d.attachments.length) return
  setDraft(EMPTY)
  try {
    const { conversationId } = await api.send({ conversationId: active, projectId, text: d.text, attachments: d.attachments, model: pickedModel, temporary, spoken: d.spoken })
    const conversations = await api.conversations(); set({ conversations }); if (!active && get().active === null) await open(conversationId, projectId, temporary)
  } catch (e) { setDraft(d, active ?? ''); fail(e) } // the message is never lost
}
/** Sends a text as it is, beside whatever is being typed. */
export async function say(text: string): Promise<boolean> {
  const { active, projectId, pickedModel } = get()
  try { await api.send({ conversationId: active, projectId, text, attachments: [], model: pickedModel }); return true } catch (e) { fail(e); return false }
}

function chime() {
  const a = new AudioContext(), g = a.createGain(); g.connect(a.destination); g.gain.setValueAtTime(0, a.currentTime); g.gain.linearRampToValueAtTime(0.06, a.currentTime + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + 0.9)
  for (const f of [392, 587.3]) { const o = a.createOscillator(); o.frequency.value = f; o.connect(g); o.start(); o.stop(a.currentTime + 0.9) } setTimeout(() => a.close(), 1200)
}
api.onEvent(e => {
  const s = get()
  // The buddy follows whichever answer is moving, on screen or not.
  if (e.type === 'delta') { if (s.mood !== 'write') set({ mood: 'write' }) } else if (e.type === 'message' && e.message.role === 'assistant') set({ mood: ({ streaming: e.message.text ? 'write' : 'think', done: 'happy', error: 'sad', stopped: 'free' } as const)[e.message.status] })
  if (e.type === 'trace') { if (e.conversationId === s.active) set({ messages: s.messages.map(m => m.id === e.messageId ? { ...m, trace: e.trace } : m) }); return }
  if (e.type === 'asks') return set({ asks: e.asks })
  if (e.type === 'queued') return set({ queued: { ...s.queued, [e.conversationId]: e.texts } })
  if (e.type === 'gone') return set({ messages: s.messages.filter(m => m.id !== e.messageId) })
  if (e.type === 'away') return set({ away: e.away })
  if (e.type === 'show') return void open(e.conversationId)
  if (e.type === 'progress') return set({ progress: e.progress, ...(e.gained.length ? { gained: e.gained } : {}), ...(e.settings && s.settings ? { settings: { ...s.settings, buddy: e.settings.buddy } } : {}) })
  if (e.type === 'usage') set({ usage: e.usage })
  else if (e.type === 'conversations') void api.conversations().then(conversations => { set({ conversations }); const a = get().active; if (a && !get().temporary && !conversations.some(c => c.id === a)) void open(null) })
  else if (e.type === 'update') set({ update: e.update })
  else if (e.type === 'conversation') { set({ conversations: [e.conversation, ...s.conversations.filter(c => c.id !== e.conversation.id)].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt) }); if (s.settings.theme.sounds) chime() }
  else if (e.type === 'delta') { if (e.conversationId === s.active) set({ messages: s.messages.map(m => m.id === e.messageId ? { ...m, text: m.text + e.text } : m) }) }
  else if (e.message.conversationId === s.active) set({ messages: s.messages.some(m => m.id === e.message.id) ? s.messages.map(m => m.id === e.message.id ? e.message : m) : [...(e.message.role === 'assistant' ? s.messages.slice(0, s.messages.findLastIndex(m => m.role === 'user') + 1) : s.messages), e.message] }) // a new answer takes the place of the last one
})
