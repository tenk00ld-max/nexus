import { randomUUID } from 'node:crypto'
import { allowed, asksPrompt, concisePrompt, HISTORY_LIMIT, localModelInstruction, personalityPrompt, recent, rewriter, rewriteRequest, route, settle, detectLanguage, TITLE_RULE, TitleFilter, titleFrom, DEFAULT_PERSONALITY, type Mode, type Model } from '@nexus/core'
import type { Attachment, ChatEvent, Message, SendRequest, Settings, Trace } from '../shared/api.ts'
import type { Database } from './db.ts'
import { ProviderError, type Provider, type Turn } from './provider.ts'

const turn = (m: Message): Turn => ({ role: m.role, text: m.text, attachments: m.attachments })
const MIME = /^image\/(png|jpeg|gif|webp)$/
export function checkAttachments(list: Attachment[]) {
  if (!Array.isArray(list) || list.length > 20) throw new Error('too-many-files')
  for (const a of list) {
    if (typeof a.name !== 'string' || typeof a.data !== 'string') throw new Error('unreadable-file')
    if (a.kind === 'image' ? !MIME.test(a.mime) || a.data.length > 7_000_000 : a.kind !== 'text' || a.data.length > 400_000) throw new Error('file-too-large')
  }
}

/** Commands that Claude Code itself carries out. They must reach it alone, word for word. */
const NATIVE = /^\/(?:compact|context|usage|recap)(?=\s|$)/

export class Chat {
  private running = new Map<string, AbortController>()
  constructor(private db: Database, private providers: Provider[], private settings: () => Settings, private emit: (e: ChatEvent) => void) {}

  /** Models of every AI that is switched on and answers, with the person's own ratings. */
  async models(): Promise<Model[]> {
    const s = this.settings(), lists = await Promise.all(this.providers.filter(p => s.integrations[p.id]).map(p => p.models().catch(() => [])))
    return lists.flat().map(m => ({ ...m, ...s.modelEdits[m.id] }))
  }
  async preview(text: string, model: string | null, needsVision: boolean) {
    const s = this.settings(), native = NATIVE.test(text), all = await this.models()
    return route(text, native ? all.filter(m => m.provider === 'claude-code') : all, { ...s.router, ...(s.concise === 'max' && s.router.priority === 'balanced' ? { priority: 'economy' as const } : {}), manual: model, needsVision })
  }

  async send(r: SendRequest) {
    const text = r.text.trim(); checkAttachments(r.attachments); if (!text && !r.attachments.length) throw new Error('empty')
    if (r.conversationId && this.running.has(r.conversationId)) throw new Error('busy')
    const chosen = await this.preview(text, r.model, r.attachments.some(a => a.kind === 'image')); if (!chosen) throw new Error('no-model')
    const c = r.conversationId ? this.db.conversation(r.conversationId) : this.db.addConversation(titleFrom(text) || r.attachments[0]?.name || 'NEXUS', r.projectId)
    const asked = this.db.addMessage({ conversationId: c.id, role: 'user', text, attachments: r.attachments, status: 'done' })
    this.emit({ type: 'message', message: asked }); void this.answer(c.id, asked, chosen, !r.conversationId && !NATIVE.test(text))
    return { conversationId: c.id }
  }
  async retry(conversationId: string, model: string | null) {
    if (this.running.has(conversationId)) throw new Error('busy')
    const all = this.db.messages(conversationId), asked = all.findLast(m => m.role === 'user'); if (!asked) throw new Error('empty')
    const chosen = await this.preview(asked.text, model, asked.attachments.some(a => a.kind === 'image')); if (!chosen) throw new Error('no-model')
    for (const m of all) if (m.seq > asked.seq) this.db.deleteMessage(m.id)
    this.db.setSession(conversationId, null); void this.answer(conversationId, asked, chosen)
  }
  get busy() { return this.running.size > 0 }
  stop(id: string) { this.running.get(id)?.abort() }
  stopAll() { for (const c of this.running.values()) c.abort() }

  private async answer(id: string, asked: Message, chosen: NonNullable<Awaited<ReturnType<Chat['preview']>>>, first = false) {
    const control = new AbortController(); this.running.set(id, control)
    const reply = this.db.addMessage({ conversationId: id, role: 'assistant', text: '', model: chosen.model.id, status: 'streaming' })
    const record = (m: Model, reasons: string[]) => this.db.addRoute({ conversationId: id, modelId: m.id, how: chosen.how, task: chosen.classification.task, complexity: chosen.classification.complexity, reasons })
    record(chosen.model, chosen.reasons); this.emit({ type: 'message', message: reply })
    let head = new TitleFilter(); const title = this.db.conversation(id).title; let saved = Date.now()
    const onText = (raw: string, all = false) => {
      const text = all ? raw : head.push(raw); if (!text) return
      reply.text += text; this.emit({ type: 'delta', conversationId: id, messageId: reply.id, text })
      if (Date.now() - saved > 1000) { saved = Date.now(); this.db.saveMessage(reply) }
    }
    try {
      try { await this.ask(id, asked, reply, chosen.model, control.signal, onText) }
      catch (e) {
        // Another model may take over only if nothing was shown yet and the person did not pick this one.
        const s = this.settings(), spare = chosen.how !== 'manual' && !reply.text && !control.signal.aborted
          ? allowed(await this.models(), s.router.blocked).find(m => m.id === s.router.fallback && m.id !== chosen.model.id && (m.vision || !asked.attachments.some(a => a.kind === 'image'))) : undefined
        if (!spare) throw e
        head = new TitleFilter(); reply.model = spare.id; record(spare, ['fallback']); this.emit({ type: 'message', message: { ...reply } })
        await this.ask(id, asked, reply, spare, control.signal, onText)
      }
      onText(head.end(), true); reply.status = control.signal.aborted ? 'stopped' : 'done'
      if (NATIVE.test(asked.text) && !reply.text.trim()) reply.text = '✓'
    } catch (e) {
      reply.status = 'error'; reply.error = e instanceof ProviderError ? `${e.code}:${e.detail}` : `failed:${(e as Error).message}`
    }
    this.running.delete(id)
    try { this.db.conversation(id) } catch { return } // deleted while it was answering
    if (reply.status !== 'done') this.db.setSession(id, null)
    if (first && head.title && this.db.conversation(id).title === title) this.db.editConversation(id, { title: head.title }) // unless the person renamed it meanwhile
    this.db.saveMessage(reply); this.db.touch(id)
    this.emit({ type: 'message', message: { ...reply } }); const { session: _, seen: __, ...conversation } = this.db.conversation(id); this.emit({ type: 'conversation', conversation })
  }

  private async ask(id: string, asked: Message, reply: Message, model: Model, signal: AbortSignal, onText: (t: string, all?: boolean) => void) {
    const s = this.settings(); if (s.router.blocked.includes(model.id)) throw new ProviderError('failed', 'blocked')
    const provider = this.providers.find(p => p.id === model.provider)!, c = this.db.conversation(id), project = c.projectId ? this.db.project(c.projectId) : null
    const personality = s.personalities.find(p => p.id === s.personalityId) ?? DEFAULT_PERSONALITY
    const system = personalityPrompt(personality) + (s.person.name ? `\nThe person is called ${s.person.name}.` : '') + (project ? `\n\nCurrent project: ${project.name}\n${project.notes}` : '') + [concisePrompt(s.concise), asksPrompt(s.asks), TITLE_RULE].filter(Boolean).map(x => `\n\n${x}`).join('')
    // Claude Code refuses a “/word” it does not know, and the question is lost. A space makes it plain words. Skills are called that way, so they stay.
    const message = turn(asked); if (message.text.startsWith('/') && !NATIVE.test(message.text) && !s.claude.skills) message.text = ` ${message.text}`
    const past = this.db.messages(id).filter(m => m.seq < asked.seq && m.text), lately = (list: Message[]) => recent(list, HISTORY_LIMIT[s.concise]).map(turn), base = { model: model.ref, system, message, signal, onText: (t: string) => onText(t), ...(s.concise === 'max' && model.provider === 'claude-code' && !/haiku-4/.test(model.ref) ? { effort: 'low' as const } : {}) }
    const onTrace = (trace: Trace) => { reply.trace = trace; this.db.saveMessage(reply); this.emit({ type: 'trace', conversationId: id, messageId: reply.id, trace }) }
    if (model.provider !== 'claude-code') onTrace({ program: 'Ollama', version: null, folder: null, tools: [], known: [], skills: [], connectors: [], files: [] })
    if (model.provider !== 'claude-code') return provider.chat({ ...base, history: lately(past) })
    const folder = project?.canRead ? project.folder : null, extras = s.claude, write = !!project?.canWrite, onUsage = (usage: import('../shared/api.ts').PlanUsage[]) => this.emit({ type: 'usage', usage })
    const start = async () => { const session = randomUUID(); await provider.chat({ ...base, folder, write, extras, onTrace, onUsage, history: lately(past), session: { id: session, resume: false } }); this.db.setSession(id, session, reply.seq) }
    if (NATIVE.test(asked.text)) {
      if (!c.session && asked.text.startsWith('/compact')) return onText(s.language === 'fr' ? 'Rien à compacter : la conversation est encore courte.' : 'Nothing to compact: this conversation is still short.', true)
      return provider.chat({ ...base, folder, extras, onTrace, onUsage, history: [], ...(c.session ? { session: { id: c.session, resume: true } } : {}) })
    }
    if (!c.session) return start()
    try { await provider.chat({ ...base, folder, write, extras, onTrace, onUsage, history: past.filter(m => m.seq > c.seen && !NATIVE.test(m.text)).map(turn), session: { id: c.session, resume: true } }); this.db.setSession(id, c.session, reply.seq) }
    catch (e) { if (e instanceof ProviderError && e.code === 'session-lost') return start(); throw e }
  }

  /** Prompt OP at its best: the lightest Claude rewrites, knowing what was said just before. */
  async optimizeWithClaude(text: string, mode: Mode, conversationId: string | null, projectId: string | null) {
    const s = this.settings(), source = String(text).trim().slice(0, 60_000), provider = this.providers.find(p => p.id === 'claude-code')!
    const m = s.integrations['claude-code'] ? allowed(await provider.models(), s.router.blocked).sort((a, b) => a.cost - b.cost)[0]?.ref : undefined
    if (!m || !source) throw new Error('no-model')
    const past = conversationId ? this.db.messages(conversationId).filter(x => x.text && x.status !== 'error') : [], p = projectId ? this.db.project(projectId) : null
    let out = ''; const signal = AbortSignal.timeout(90_000), language = detectLanguage(source) === 'fr' ? 'fr' : 'en'
    await provider.chat({ model: m, effort: 'low', system: rewriter(mode, language), history: [], message: { role: 'user', text: rewriteRequest(source, { conversation: past, project: p ? `${p.name}\n${p.notes}` : '' }), attachments: [] }, signal, onText: t => { out += t } })
    const done = signal.aborted ? '' : settle(source, out, language === 'fr'); if (!done) throw new Error('failed'); return done
  }

  /** Prompt OP's optional third engine. Only ever talks to the local model. */
  async optimizeLocally(text: string, mode: Mode) {
    const s = this.settings(), local = this.providers.find(p => p.id === 'ollama')!, models = s.integrations.ollama ? await local.models() : []
    const m = models.find(x => x.id === s.promptOp.localModel) ?? models[0]; if (!m) throw new Error('no-local-model')
    let out = ''; await local.chat({ model: m.ref, system: 'You rewrite prompts. You never answer them.', history: [], message: { role: 'user', text: localModelInstruction(text, mode), attachments: [] }, signal: AbortSignal.timeout(120_000), onText: t => { out += t } })
    out = out.replace(/<think>[\s\S]*?<\/think>/g, '').replace(/^\s*<prompt>|<\/prompt>\s*$/g, '').trim(); if (!out) throw new Error('no-local-model'); return out
  }
}
