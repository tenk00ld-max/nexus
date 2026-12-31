import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { summary, worth, type Deed, type Month } from '@nexus/core'
import type { Attachment, Category, Conversation, Message, Project, RouteRecord } from '../shared/api.ts'

/** Each entry brings the database from version n to n + 1. Never edit one that has shipped. */
const MIGRATIONS = [`
  create table settings (key text primary key, value text not null) strict;
  create table projects (id text primary key, name text not null, notes text not null default '', folder text, can_read integer not null default 0, created_at integer not null) strict;
  create table conversations (id text primary key, title text not null, project_id text references projects(id) on delete set null, pinned integer not null default 0,
    claude_session text, claude_seen integer not null default 0, updated_at integer not null) strict;
  create table messages (seq integer primary key autoincrement, id text unique not null, conversation_id text not null references conversations(id) on delete cascade,
    role text not null, text text not null, attachments text not null default '[]', model text, status text not null, error text, created_at integer not null) strict;
  create index messages_by_conversation on messages(conversation_id, seq);
  create table routes (id integer primary key autoincrement, at integer not null, conversation_id text not null, model_id text not null, how text not null, task text not null, complexity real not null, reasons text not null) strict;
`, `
  alter table messages add column trace text;
  alter table projects add column can_write integer not null default 0;
`, `
  create table categories (id text primary key, name text not null, color text not null, created_at integer not null) strict;
  alter table conversations add column category_id text references categories(id) on delete set null;
`, `
  alter table conversations add column source text;
  alter table conversations add column source_title text;
  alter table conversations add column source_count integer;
`, `
  alter table conversations add column temporary integer not null default 0;
`, `
  create table activity (id integer primary key autoincrement, at integer not null, kind text not null, conversation_id text not null, project_id text, model text, words integer not null default 0, tokens integer not null default 0,
    files integer not null default 0, steps integer not null default 0, ms integer not null default 0, spoken integer not null default 0) strict;
  create index activity_by_time on activity(at);
  insert into activity (at, kind, conversation_id, project_id, model, words, tokens, files, steps)
    select m.created_at, case m.role when 'user' then 'sent' else 'answer' end, c.id, c.project_id, m.model, length(trim(m.text)) - length(replace(trim(m.text), ' ', '')) + 1,
      coalesce(json_extract(m.trace, '$.spent.written'), 0), coalesce(json_array_length(m.trace, '$.files'), 0), coalesce(json_array_length(m.trace, '$.steps'), 0)
    from messages m join conversations c on c.id = m.conversation_id where c.temporary = 0 and c.source is null and (m.role = 'user' or m.status = 'done') group by m.role, m.created_at, m.text order by m.created_at;
`]

type Row = Record<string, any>
const toMessage = (r: Row): Message => ({ id: r.id, seq: r.seq, conversationId: r.conversation_id, role: r.role, text: r.text, attachments: JSON.parse(r.attachments), model: r.model, status: r.status, error: r.error, createdAt: r.created_at, trace: r.trace ? JSON.parse(r.trace) : null })
const toConversation = (r: Row): Conversation => ({ id: r.id, title: r.title, projectId: r.project_id, categoryId: r.category_id, pinned: !!r.pinned, updatedAt: r.updated_at, temporary: !!r.temporary })
const toProject = (r: Row): Project => ({ id: r.id, name: r.name, notes: r.notes, folder: r.folder, canRead: !!r.can_read, canWrite: !!r.can_write, createdAt: r.created_at })

export class Database {
  private db: DatabaseSync
  constructor(file: string) {
    this.db = new DatabaseSync(file)
    this.db.exec('pragma journal_mode = wal; pragma foreign_keys = on; pragma secure_delete = on')
    const at = (this.db.prepare('pragma user_version').get() as Row).user_version as number
    if (at > MIGRATIONS.length) throw new Error('This data was written by a newer version of NEXUS.')
    for (let v = at; v < MIGRATIONS.length; v++) this.db.exec(`begin; ${MIGRATIONS[v]} pragma user_version = ${v + 1}; commit`)
    // An answer that was being written when the app closed is kept as it was.
    this.db.exec("update messages set status = 'stopped' where status = 'streaming'")
    this.forgetTemporary()
  }
  forgetTemporary() { this.db.exec('delete from routes where conversation_id in (select id from conversations where temporary = 1); delete from conversations where temporary = 1') }
  private all(sql: string, ...a: any[]) { return this.db.prepare(sql).all(...a) as Row[] }
  private one(sql: string, ...a: any[]) { return this.db.prepare(sql).get(...a) as Row | undefined }
  private run(sql: string, ...a: any[]) { return this.db.prepare(sql).run(...a) }
  close() { this.db.close() }

  setting(key: string): unknown { const r = this.one('select value from settings where key = ?', key); return r && JSON.parse(r.value) }
  saveSetting(key: string, value: unknown) { this.run('insert into settings values (?, ?) on conflict (key) do update set value = excluded.value', key, JSON.stringify(value)) }

  conversations() { return this.all('select * from conversations where temporary = 0 order by pinned desc, updated_at desc').map(toConversation) }
  conversation(id: string) { const r = this.one('select * from conversations where id = ?', id); if (!r) throw new Error('conversation-not-found'); return { ...toConversation(r), session: r.claude_session as string | null, seen: r.claude_seen as number } }
  addConversation(title: string, projectId: string | null, temporary = false) { const id = randomUUID(); this.run('insert into conversations (id, title, project_id, updated_at, temporary) values (?, ?, ?, ?, ?)', id, title, projectId, Date.now(), Number(temporary)); return this.conversation(id) }
  editConversation(id: string, p: { title?: string; projectId?: string | null; categoryId?: string | null; pinned?: boolean }) {
    const c = this.conversation(id)
    this.run('update conversations set title = ?, project_id = ?, category_id = ?, pinned = ? where id = ?', p.title?.trim().slice(0, 120) || c.title, p.projectId === undefined ? c.projectId : p.projectId, p.categoryId === undefined ? c.categoryId : p.categoryId, Number(p.pinned ?? c.pinned), id); return toConversation(this.one('select * from conversations where id = ?', id)!)
  }
  /** A copy of a conversation as it was at message number `seq`, that message included. */
  copyConversation(id: string, seq: number, title: string) {
    const c = this.conversation(id), to = this.addConversation(title.slice(0, 120), c.projectId, c.temporary).id; this.run('update conversations set category_id = ? where id = ?', c.categoryId, to)
    this.run("insert into messages (id, conversation_id, role, text, attachments, model, status, error, created_at, trace) select lower(hex(randomblob(16))), ?, role, text, attachments, model, case status when 'streaming' then 'stopped' else status end, error, created_at, trace from messages where conversation_id = ? and seq <= ? order by seq", to, id, seq)
    return toConversation(this.one('select * from conversations where id = ?', to)!)
  }
  /** The conversation copied from this Claude Code session, and what the person did to it since. */
  imported(source: string) {
    const r = this.one('select * from conversations where source = ?', source); if (!r) return undefined
    const m = this.one('select count(*) n, count(model) here from messages where conversation_id = ?', r.id) as Row // only answers written here name a model
    return { id: r.id as string, title: r.title as string, renamed: r.title !== r.source_title, touched: m.n !== r.source_count || m.here > 0 }
  }
  /** A copy made by 0.6.1, which did not write down where it came from: same first message, same length. */
  likeImported(first: string, count: number) {
    const r = this.one("select c.* from conversations c where c.source is null and c.claude_session is null and (select count(*) from messages m where m.conversation_id = c.id) = ? and (select m.text from messages m where m.conversation_id = c.id and m.role = 'user' order by m.seq limit 1) = ?", count, first)
    return r && { id: r.id as string, title: r.title as string, renamed: r.title !== first.replace(/\s+/g, ' ').slice(0, 80), touched: false }
  }
  keepImport(id: string | null, c: { source: string; title: string; at: number; messages: { role: Message['role']; text: string }[] }) {
    this.db.exec('begin')
    try {
      const to = id ?? this.addConversation(c.title, null).id; this.run('delete from messages where conversation_id = ?', to)
      for (const m of c.messages) this.addMessage({ conversationId: to, role: m.role, text: m.text, status: 'done' })
      this.run('update conversations set title = ?, source = ?, source_title = ?, source_count = ?, updated_at = ? where id = ?', c.title, c.source, c.title, c.messages.length, c.at, to); this.db.exec('commit')
    } catch (e) { this.db.exec('rollback'); throw e }
  }
  touch(id: string) { this.run('update conversations set updated_at = ? where id = ?', Date.now(), id) }
  setSession(id: string, session: string | null, seen = 0) { this.run('update conversations set claude_session = ?, claude_seen = ? where id = ?', session, seen, id) }
  deleteConversation(id: string) { this.run('delete from conversations where id = ?', id); this.run('delete from routes where conversation_id = ?', id) }
  search(text: string) {
    const like = `%${text.replace(/[\\%_]/g, '\\$&')}%`
    return this.all("select distinct c.id from conversations c left join messages m on m.conversation_id = c.id where c.temporary = 0 and (c.title like ? escape '\\' or m.text like ? escape '\\')", like, like).map(r => r.id as string)
  }

  message(id: string) { const r = this.one('select * from messages where id = ?', id); if (!r) throw new Error('file-gone'); return toMessage(r) }
  messages(conversationId: string) { return this.all('select * from messages where conversation_id = ? order by seq', conversationId).map(toMessage) }
  addMessage(m: { conversationId: string; role: Message['role']; text: string; attachments?: Attachment[]; model?: string | null; status: Message['status'] }) {
    const id = randomUUID()
    this.run('insert into messages (id, conversation_id, role, text, attachments, model, status, created_at) values (?, ?, ?, ?, ?, ?, ?, ?)', id, m.conversationId, m.role, m.text, JSON.stringify(m.attachments ?? []), m.model ?? null, m.status, Date.now())
    return toMessage(this.one('select * from messages where id = ?', id)!)
  }
  saveMessage(m: Message) { this.run('update messages set text = ?, model = ?, status = ?, error = ?, trace = ? where id = ?', m.text, m.model, m.status, m.error, m.trace && JSON.stringify(m.trace), m.id) }
  rewriteMessage(id: string, text: string) { this.run('update messages set text = ? where id = ?', text, id) }
  deleteMessage(id: string) { this.run('delete from messages where id = ?', id) }

  categories(): Category[] { return this.all('select * from categories order by created_at').map(r => ({ id: r.id, name: r.name, color: r.color })) }
  saveCategory(p: { id?: string; name: string; color: string }): Category {
    const id = p.id ?? randomUUID(), name = p.name.trim().slice(0, 40); if (!name) throw new Error('name-required')
    const color = /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : '#ff7628'
    this.run('insert into categories values (?, ?, ?, ?) on conflict (id) do update set name = excluded.name, color = excluded.color', id, name, color, Date.now())
    return { id, name, color }
  }
  deleteCategory(id: string) { this.run('delete from categories where id = ?', id) }

  projects() { return this.all('select * from projects order by name collate nocase').map(toProject) }
  project(id: string) { const r = this.one('select * from projects where id = ?', id); if (!r) throw new Error('project-not-found'); return toProject(r) }
  saveProject(p: { id?: string; name: string; notes: string; canRead: boolean; canWrite?: boolean }) {
    const id = p.id ?? randomUUID(), name = p.name.trim().slice(0, 80); if (!name) throw new Error('name-required')
    if (p.id) { this.project(id); this.run('update projects set name = ?, notes = ?, can_read = ?, can_write = ? where id = ?', name, p.notes.slice(0, 20000), Number(!!p.canRead || !!p.canWrite), Number(!!p.canWrite), id) }
    else this.run('insert into projects (id, name, notes, can_read, can_write, created_at) values (?, ?, ?, ?, ?, ?)', id, name, p.notes.slice(0, 20000), Number(!!p.canRead || !!p.canWrite), Number(!!p.canWrite), Date.now())
    return this.project(id)
  }
  setProjectFolder(id: string, folder: string | null) { this.run('update projects set folder = ?, can_read = 0, can_write = 0 where id = ?', folder, id); return this.project(id) }
  deleteProject(id: string) { this.run('delete from projects where id = ?', id) }

  /** Remembers that something was done, never what was said. A temporary conversation leaves nothing. */
  count(m: Message, spoken = false) {
    const c = this.conversation(m.conversationId); if (c.temporary) return; const t = m.trace, sent = m.role === 'user'
    this.run('insert into activity (at, kind, conversation_id, project_id, model, words, tokens, files, steps, ms, spoken) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', sent ? m.createdAt : Date.now(), sent ? 'sent' : 'answer', c.id, c.projectId, m.model, m.text.trim().split(/\s+/).length, Math.round(t?.spent?.written ?? 0), t?.files.length ?? 0, t?.steps?.length ?? 0, sent ? 0 : Date.now() - m.createdAt, Number(spoken))
  }
  deeds(): Deed[] { return this.all('select * from activity order by at').map(r => ({ at: r.at, kind: r.kind, place: r.project_id ? `p:${r.project_id}` : `c:${r.conversation_id}`, conversation: r.conversation_id, model: r.model, words: r.words, tokens: r.tokens, files: r.files, steps: r.steps, ms: r.ms, spoken: !!r.spoken })) }
  xp() { return this.deeds().reduce((n, d) => n + worth(d), 0) }
  /** The month, with the names of what still exists. */
  month(month: string): Month & { names: Record<string, string> } {
    const m = summary(this.deeds(), month), projects = new Map(this.projects().map(p => [`p:${p.id}`, p.name])), chats = new Map(this.conversations().map(c => [`c:${c.id}`, c.title]))
    return { ...m, names: Object.fromEntries(m.places.flatMap(({ id }) => { const n = projects.get(id) ?? chats.get(id); return n ? [[id, n]] : [] })) }
  }

  addRoute(r: Omit<RouteRecord, 'id' | 'at'>) { this.run('insert into routes (at, conversation_id, model_id, how, task, complexity, reasons) values (?, ?, ?, ?, ?, ?, ?)', Date.now(), r.conversationId, r.modelId, r.how, r.task, r.complexity, JSON.stringify(r.reasons)) }
  routes(): RouteRecord[] { return this.all('select * from routes order by id desc limit 200').map(r => ({ id: r.id, at: r.at, conversationId: r.conversation_id, modelId: r.model_id, how: r.how, task: r.task, complexity: r.complexity, reasons: JSON.parse(r.reasons) })) }
  clearRoutes() { this.run('delete from routes') }

  dump() { return { conversations: this.conversations().map(c => ({ ...c, messages: this.messages(c.id) })), categories: this.categories(), projects: this.projects(), routes: this.routes(), activity: this.deeds() } }
  erase() {
    // Which Claude Code conversations were already brought in stays known, or the next start would bring them all back.
    const seen = this.setting('claudeHistory') as Record<string, object> | undefined
    this.db.exec('delete from messages; delete from conversations; delete from projects; delete from categories; delete from routes; delete from activity; delete from settings; vacuum; pragma wal_checkpoint(truncate)')
    if (seen) this.saveSetting('claudeHistory', Object.fromEntries(Object.entries(seen).map(([k, v]) => [k, { ...v, kept: true }])))
  }
}
