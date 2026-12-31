import { randomUUID } from 'node:crypto'
import { allowed, asksPrompt, CARE_RULE, concisePrompt, effortFor, HISTORY_LIMIT, localModelInstruction, parseSplit, personalityPrompt, recent, rewriter, rewriteRequest, route, settle, SPLIT_RULE, withTasks, detectLanguage, TITLE_RULE, TitleFilter, titleFrom, DEFAULT_PERSONALITY, type Mode, type Model } from '@nexus/core'
import type { Access, AccessAnswer, AccessAsk, Attachment, ChatEvent, Message, PlanUsage, SendRequest, Settings, Trace } from '../shared/api.ts'
import type { Database } from './db.ts'
import { memoryRule, NO_MEMORY, notesFolder, notesIndex, REMEMBER } from './memory.ts'
import { ProviderError, type Provider, type Turn } from './provider.ts'
import { PLAN, type Tool, type Tools } from './tools.ts'

const turn = (m: Message): Turn => ({ role: m.role, text: m.text, attachments: m.attachments })
const MIME = /^image\/(png|jpeg|gif|webp)$/
export function checkAttachments(list: Attachment[]) {
  if (!Array.isArray(list) || list.length > 20) throw new Error('too-many-files')
  for (const a of list) {
    if (typeof a.name !== 'string' || typeof a.data !== 'string') throw new Error('unreadable-file')
    if (a.kind === 'pdf' ? a.mime !== 'application/pdf' || a.data.length > 14_000_000 : a.kind === 'image' ? !MIME.test(a.mime) || a.data.length > 7_000_000 : a.kind !== 'text' || a.data.length > 400_000) throw new Error('file-too-large')
  }
}

const has = (kind: Attachment['kind'], m: Pick<Message, 'attachments'>) => m.attachments.some(a => a.kind === kind)

/** Commands that Claude Code itself carries out. They must reach it alone, word for word. */
const NATIVE = /^\/(?:compact|context|usage|recap)(?=\s|$)/

export class Chat {
  private running = new Map<string, AbortController>()
  private splitting = new Map<string, Promise<string>>()
  /** Messages sent while an answer is being written, and the way to hand them to the AI at work. */
  private later = new Map<string, SendRequest[]>()
  private ears = new Map<string, (m: Turn) => boolean>()
  private waiting = new Map<string, { ask: AccessAsk; done: (ok: boolean) => void }>()
  /** What the person allowed for a whole conversation. Kept in memory only. */
  private granted = new Map<string, Set<Access['kind']>>()
  constructor(private db: Database, private providers: Provider[], private settings: () => Settings, private emit: (e: ChatEvent) => void,
    /** What NEXUS lends to Claude: `browser` gives the tools of one conversation, `home` is the folder used when none is open. */
    private lend?: { tools: Tools; home: string; browser?(id: string, permit: (a: Access) => Promise<boolean>): Tool[] }) {}

  /** Models of every AI that is switched on and answers, with the person's own ratings. */
  async models(): Promise<Model[]> {
    const s = this.settings(), lists = await Promise.all(this.providers.filter(p => s.integrations[p.id]).map(p => p.models().catch(() => [])))
    return lists.flat().map(m => ({ ...m, ...s.modelEdits[m.id] }))
  }
  async preview(text: string, model: string | null, needsVision: boolean, pdf = false) {
    const s = this.settings(), native = pdf || NATIVE.test(text), all = await this.models()
    return route(text, native ? all.filter(m => m.provider === 'claude-code') : all, { ...s.router, ...(s.concise === 'max' && s.router.priority === 'balanced' ? { priority: 'economy' as const } : {}), manual: model, needsVision })
  }

  /** `alone`: a task that was itself handed over is done, never handed over again. */
  async send(r: SendRequest, alone = false) {
    const text = r.text.trim(); checkAttachments(r.attachments); if (!text && !r.attachments.length) throw new Error('empty')
    if (r.conversationId && this.running.has(r.conversationId)) { // read as soon as possible, or answered next
      const w = { ...r, text }; this.later.set(r.conversationId, [...this.later.get(r.conversationId) ?? [], w]); this.tellLater(r.conversationId); this.hand(r.conversationId, w); return { conversationId: r.conversationId }
    }
    const chosen = await this.preview(text, r.model, has('image', r), has('pdf', r)); if (!chosen) throw new Error('no-model')
    const c = r.conversationId ? this.db.conversation(r.conversationId) : this.db.addConversation(titleFrom(text) || r.attachments[0]?.name || 'NEXUS', r.projectId, !!r.temporary)
    const asked = this.db.addMessage({ conversationId: c.id, role: 'user', text, attachments: r.attachments, status: 'done' })
    if (!alone) this.db.count(asked, r.spoken)
    this.emit({ type: 'message', message: asked }); void this.answer(c.id, asked, chosen, !r.conversationId && !NATIVE.test(text), !alone)
    return { conversationId: c.id }
  }
  private tellLater(id: string) { this.emit({ type: 'queued', conversationId: id, texts: (this.later.get(id) ?? []).map(w => w.text || w.attachments[0]?.name || '') }) }
  private hand(id: string, w: SendRequest) { if (!NATIVE.test(w.text)) this.ears.get(id)?.({ role: 'user', text: this.spoken(w.text), attachments: w.attachments }) }
  /** Claude Code refuses a “/word” it does not know, and the question is lost. A space makes it plain words. Skills are called that way, so they stay. */
  private spoken(text: string) { return text.startsWith('/') && !NATIVE.test(text) && !this.settings().claude.skills ? ` ${text}` : text }
  /** The AI has just read messages sent meanwhile: what it wrote so far stays above them, and the rest goes below. `reply` becomes the new answer. */
  private taken(id: string, said: string, reply: Message) {
    const all = this.later.get(id) ?? [], read = all.filter(w => !NATIVE.test(w.text) && said.includes(w.text)); if (!read.length || this.running.get(id)?.signal.aborted !== false) return
    this.later.set(id, all.filter(w => !read.includes(w))); this.tellLater(id)
    if (reply.text.trim() || reply.trace?.steps?.length) { const before = { ...structuredClone(reply), status: 'done' as const }; this.db.saveMessage(before); this.db.count(before); this.emit({ type: 'message', message: before }) }
    else { this.db.deleteMessage(reply.id); this.emit({ type: 'gone', messageId: reply.id }) }
    for (const w of read) { const message = this.db.addMessage({ conversationId: id, role: 'user', text: w.text, attachments: w.attachments, status: 'done' }); this.db.count(message, w.spoken); this.emit({ type: 'message', message }) }
    Object.assign(reply, { trace: null }, this.db.addMessage({ conversationId: id, role: 'assistant', text: '', model: reply.model, status: 'streaming' })); this.emit({ type: 'message', message: { ...reply } })
  }
  async retry(conversationId: string, model: string | null) {
    if (this.running.has(conversationId)) throw new Error('busy')
    const all = this.db.messages(conversationId), asked = all.findLast(m => m.role === 'user'); if (!asked) throw new Error('empty')
    const chosen = await this.preview(asked.text, model, has('image', asked), has('pdf', asked)); if (!chosen) throw new Error('no-model')
    for (const m of all) if (m.seq > asked.seq) this.db.deleteMessage(m.id)
    this.db.setSession(conversationId, null); void this.answer(conversationId, asked, chosen)
  }
  async editMessage(messageId: string, words: string, model: string | null) {
    const m = this.db.message(messageId), text = String(words).trim(), all = this.db.messages(m.conversationId); if (m.role !== 'user' || !text) throw new Error('empty')
    if (this.running.has(m.conversationId)) throw new Error('busy')
    if (all.some(x => x.role === 'user' && x.seq > m.seq)) return this.send({ conversationId: this.copy(m.conversationId, m.seq - 1).id, projectId: null, text, attachments: m.attachments, model })
    this.db.rewriteMessage(m.id, text); this.emit({ type: 'message', message: this.db.message(m.id) }); await this.retry(m.conversationId, model); return { conversationId: m.conversationId }
  }
  fork(messageId: string) { const m = this.db.message(messageId); return this.copy(m.conversationId, m.seq) }
  private copy(id: string, seq: number) { return this.db.copyConversation(id, seq, `${this.db.conversation(id).title} ${this.settings().language === 'fr' ? '(copie)' : '(copy)'}`) }
  /** Pressing twice, or pressing while NEXUS does it by itself, still opens one conversation. */
  splitOff(messageId: string, index: number, model: string | null = null) {
    const key = `${messageId}/${index}`, now = this.splitting.get(key) ?? this.openTask(messageId, index, model).finally(() => this.splitting.delete(key)); this.splitting.set(key, now); return now
  }
  private async openTask(messageId: string, index: number, model: string | null) {
    const m = this.db.message(messageId), { tasks } = parseSplit(m.text), task = tasks[index]; if (!task || m.role !== 'assistant') throw new Error('empty'); if (task.id) return task.id
    const from = this.db.conversation(m.conversationId), files = this.db.messages(from.id).findLast(x => x.role === 'user' && x.seq < m.seq)?.attachments ?? []
    const { conversationId } = await this.send({ conversationId: null, projectId: from.projectId, text: task.prompt, attachments: files, model }, true); this.db.editConversation(conversationId, { categoryId: from.categoryId })
    const text = withTasks(this.db.message(m.id).text, tasks.map((x, i) => i === index ? { ...x, id: conversationId } : x)); this.db.rewriteMessage(m.id, text)
    this.emit({ type: 'message', message: this.db.message(m.id) }); this.emit({ type: 'conversations' }); return conversationId
  }
  asks() { return [...this.waiting.values()].map(w => w.ask) }
  answerAsk(id: string, how: AccessAnswer) {
    const w = this.waiting.get(id); if (!w || !['once', 'always', 'no'].includes(how)) return
    if (how !== 'always') return w.done(how === 'once')
    const { conversationId, kind } = w.ask, all = this.granted.get(conversationId) ?? new Set(); this.granted.set(conversationId, all.add(kind))
    for (const x of [...this.waiting.values()]) if (x.ask.conversationId === conversationId && x.ask.kind === kind) x.done(true)
  }
  private permit(conversationId: string, a: Access, gone: AbortSignal) {
    if (gone.aborted) return Promise.resolve(false); if (this.granted.get(conversationId)?.has(a.kind)) return Promise.resolve(true)
    return new Promise<boolean>(ok => {
      const id = randomUUID(), tell = () => this.emit({ type: 'asks', asks: this.asks() }), no = () => done(false)
      const done = (yes: boolean) => { if (!this.waiting.delete(id)) return; gone.removeEventListener('abort', no); tell(); ok(yes) }
      this.waiting.set(id, { ask: { ...a, id, conversationId }, done }); gone.addEventListener('abort', no, { once: true }); tell()
    })
  }
  get busy() { return this.running.size > 0 }
  stop(id: string) { this.running.get(id)?.abort() }
  /** What was still waiting is kept in its conversation, unanswered. */
  stopAll() { for (const [id, list] of this.later) for (const w of list) this.db.addMessage({ conversationId: id, role: 'user', text: w.text, attachments: w.attachments, status: 'done' }); this.later.clear(); for (const c of this.running.values()) c.abort() }

  private async answer(id: string, asked: Message, chosen: NonNullable<Awaited<ReturnType<Chat['preview']>>>, first = false, split = false) {
    const control = new AbortController(); this.running.set(id, control)
    const reply: Message = this.db.addMessage({ conversationId: id, role: 'assistant', text: '', model: chosen.model.id, status: 'streaming' })
    const record = (m: Model, reasons: string[]) => this.db.addRoute({ conversationId: id, modelId: m.id, how: chosen.how, task: chosen.classification.task, complexity: chosen.classification.complexity, reasons })
    record(chosen.model, chosen.reasons); this.emit({ type: 'message', message: reply })
    const begun = reply.id; let head = new TitleFilter(); const title = this.db.conversation(id).title; let saved = Date.now()
    const onText = (raw: string, all = false) => {
      let text = all ? raw : head.push(raw); if (!reply.text) text = text.trimStart(); if (!text) return
      reply.text += text; this.emit({ type: 'delta', conversationId: id, messageId: reply.id, text })
      if (Date.now() - saved > 1000) { saved = Date.now(); this.db.saveMessage(reply) }
    }
    try {
      try { await this.ask(id, asked, reply, chosen.model, control.signal, onText, split) }
      catch (e) {
        // Another model may take over only if nothing was shown yet and the person did not pick this one.
        const s = this.settings(), spare = chosen.how !== 'manual' && !reply.text && reply.id === begun && !control.signal.aborted
          ? allowed(await this.models(), s.router.blocked).find(m => m.id === s.router.fallback && m.id !== chosen.model.id && (m.vision || !has('image', asked)) && (m.provider === 'claude-code' || !has('pdf', asked))) : undefined
        if (!spare) throw e
        head = new TitleFilter(); reply.model = spare.id; record(spare, ['fallback']); this.emit({ type: 'message', message: { ...reply } })
        await this.ask(id, asked, reply, spare, control.signal, onText, split)
      }
      onText(head.end(), true); reply.status = control.signal.aborted ? 'stopped' : 'done'
      if (NATIVE.test(asked.text) && !reply.text.trim()) reply.text = '✓'
    } catch (e) {
      reply.status = 'error'; reply.error = e instanceof ProviderError ? `${e.code}:${e.detail}` : `failed:${(e as Error).message}`
    }
    this.running.delete(id); this.ears.delete(id); const rest = this.later.get(id) ?? []; this.later.delete(id); if (rest.length) this.tellLater(id)
    try { this.db.conversation(id) } catch { return } // deleted while it was answering
    if (reply.status !== 'done') this.db.setSession(id, null)
    if (first && head.title && this.db.conversation(id).title === title) this.db.editConversation(id, { title: head.title }) // unless the person renamed it meanwhile
    this.db.saveMessage(reply); this.db.touch(id); if (reply.status === 'done') this.db.count(reply)
    this.emit({ type: 'message', message: { ...reply } }); const { session: _, seen: __, ...conversation } = this.db.conversation(id); if (!conversation.temporary) this.emit({ type: 'conversation', conversation })
    for (const w of rest) await this.send(w).catch(() => { this.emit({ type: 'message', message: this.db.addMessage({ conversationId: id, role: 'user', text: w.text, attachments: w.attachments, status: 'done' }) }) }) // never lost, even if no AI is left
    if (split && reply.status === 'done' && this.settings().split === 'auto') for (let i = 0, n = parseSplit(reply.text).tasks.length; i < n; i++) await this.splitOff(reply.id, i, chosen.how === 'manual' ? chosen.model.id : null).catch(e => console.error('split', e)) // its card then offers to open it by hand
  }

  private async ask(id: string, asked: Message, reply: Message, model: Model, signal: AbortSignal, onText: (t: string, all?: boolean) => void, split: boolean) {
    const s = this.settings(); if (s.router.blocked.includes(model.id)) throw new ProviderError('failed', 'blocked')
    const provider = this.providers.find(p => p.id === model.provider)!, c = this.db.conversation(id), project = c.projectId ? this.db.project(c.projectId) : null
    const personality = s.personalities.find(p => p.id === s.personalityId) ?? DEFAULT_PERSONALITY
    const claude = model.provider === 'claude-code', where = project?.canRead ? project.folder : null, own = claude && s.memory && !c.temporary, emerald = own && s.claude.connectors && s.claude.allowed.some(a => /emerald/i.test(a))
    const dir = own && s.access && this.lend && (where || !emerald) ? notesFolder(where ?? this.lend.home) : null, memory = !claude ? '' : c.temporary ? NO_MEMORY : memoryRule({ dir, emerald })
    const system = personalityPrompt(personality) + (s.person.name ? `\nThe person is called ${s.person.name}.` : '') + (project ? `\n\nCurrent project: ${project.name}\n${project.notes}` : '') + [concisePrompt(s.concise), asksPrompt(s.asks), TITLE_RULE, split && s.split !== 'off' && !c.temporary && model.provider === 'claude-code' ? SPLIT_RULE : '', model.provider === 'claude-code' && (s.access || project?.canRead && project.canWrite) ? CARE_RULE : '', memory].filter(Boolean).map(x => `\n\n${x}`).join('')
    const message = turn(asked); message.text = this.spoken(message.text)
    const past = this.db.messages(id).filter(m => m.seq < asked.seq && m.text), lately = (list: Message[]) => recent(list, HISTORY_LIMIT[s.concise]).map(turn), base = { model: model.ref, system, message, signal, onText: (t: string) => onText(t), effort: s.effort !== 'auto' ? effortFor(model, s.effort) : s.concise === 'max' ? effortFor(model, 'low') : undefined, web: s.web, ...(NATIVE.test(asked.text) ? {} : { read: (said: string) => this.taken(id, said, reply), hear: (say: (m: Turn) => boolean, open: boolean) => { if (!open) return void this.ears.delete(id); this.ears.set(id, say); for (const w of this.later.get(id) ?? []) this.hand(id, w) } }), ...(s.access ? { permit: (a: Access, gone: AbortSignal) => this.permit(id, a, gone) } : {}) }
    const onTrace = (trace: Trace) => { reply.trace = trace; this.db.saveMessage(reply); this.emit({ type: 'trace', conversationId: id, messageId: reply.id, trace }) }
    if (model.provider !== 'claude-code') onTrace({ program: 'Ollama', version: null, folder: null, tools: [], known: [], skills: [], connectors: [], files: [] })
    if (model.provider !== 'claude-code') return provider.chat({ ...base, history: lately(past) })
    const folder = where, extras = own ? s.claude : { ...s.claude, allowed: s.claude.allowed.filter(a => !/emerald/i.test(a)) }, write = !!project?.canWrite, onUsage = (usage: PlanUsage[]) => this.emit({ type: 'usage', usage })
    const lent = this.lend && (s.access || write) && !NATIVE.test(asked.text) ? await this.lend.tools.lend([PLAN, ...(dir ? [REMEMBER(dir)] : []), ...(s.access ? this.lend.browser?.(id, a => this.permit(id, a, signal)) ?? [] : [])]) : undefined
    Object.assign(base, { tools: lent, notes: dir ? { dir, index: notesIndex(dir) } : undefined })
    try {
    if (c.temporary) return await provider.chat({ ...base, folder, write, extras, onTrace, onUsage, history: lately(past) }) // no session: nothing is kept on disk
    const start = async () => { const session = randomUUID(); await provider.chat({ ...base, folder, write, extras, onTrace, onUsage, history: lately(past), session: { id: session, resume: false } }); this.db.setSession(id, session, reply.seq) }
    if (NATIVE.test(asked.text)) {
      if (!c.session && asked.text.startsWith('/compact')) return onText(s.language === 'fr' ? 'Rien à compacter : la conversation est encore courte.' : 'Nothing to compact: this conversation is still short.', true)
      return await provider.chat({ ...base, folder, extras, onTrace, onUsage, history: [], ...(c.session ? { session: { id: c.session, resume: true } } : {}) })
    }
    if (!c.session) return await start()
    try { await provider.chat({ ...base, folder, write, extras, onTrace, onUsage, history: past.filter(m => m.seq > c.seen && !NATIVE.test(m.text)).map(turn), session: { id: c.session, resume: true } }); this.db.setSession(id, c.session, reply.seq) }
    catch (e) { if (e instanceof ProviderError && e.code === 'session-lost') return await start(); throw e }
    } finally { lent?.end() }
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
