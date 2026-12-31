import { CARE_RULE, CLAUDE_MODELS, parseSplit } from '@nexus/core'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { ChatEvent, Settings } from '../src/shared/api.ts'
import { Chat } from '../src/main/chat.ts'
import { accessOf } from '../src/main/access.ts'
import { claudeCode, findClaude, runClaude, terminals } from '../src/main/claude-code.ts'
import { Database } from '../src/main/db.ts'
import { ollama } from '../src/main/ollama.ts'
import { connectorAddress, Plugins, rank, readCatalogue, readConnectors, readRegistry } from '../src/main/plugins.ts'
import { changesSince, CHANGES } from '../src/shared/changes.ts'
import { isNote, notesFolder, notesIndex, REMEMBER } from '../src/main/memory.ts'
import { PLAN, Tools } from '../src/main/tools.ts'
import { kindOf, pieces } from '../src/shared/made.ts'
import { checkPatch, defaults, revive } from '../src/main/settings.ts'
import { fetchSkin } from '../src/main/skins.ts'
import { Updates, type Updater } from '../src/main/updates.ts'

/** Puts the stand-in where Claude Code would be. Windows cannot start a script, so there it is laid out like an npm install. */
function install(dir: string) {
  const fake = join(import.meta.dirname, 'fake-claude.mjs'); if (process.platform !== 'win32') { copyFileSync(fake, join(dir, 'claude.mjs')); return join(dir, 'claude.mjs') }
  const pkg = join(dir, 'node_modules', '@anthropic-ai', 'claude-code'); mkdirSync(pkg, { recursive: true }); copyFileSync(fake, join(pkg, 'cli.js')); writeFileSync(join(pkg, 'package.json'), '{"type":"module"}'); writeFileSync(join(dir, 'claude.cmd'), '@exit 1'); return join(dir, 'claude.cmd')
}
let dir: string, db: Database, s: Settings, events: ChatEvent[], chat: Chat, server: Server, asked: any[]
const calls = () => existsSync(join(dir, 'log')) ? readFileSync(join(dir, 'log'), 'utf8').trim().split('\n').map(l => JSON.parse(l)) : []
const arg = (n: number, name: string) => { const { args } = calls()[n]; return args.includes(name) ? args[args.indexOf(name) + 1] : undefined }
const settled = async (id: string) => { for (let i = 0; i < 400; i++) { const m = db.messages(id).at(-1); if (m?.role === 'assistant' && m.status !== 'streaming') return m; await new Promise(r => setTimeout(r, 20)) } throw new Error('never settled') }
const send = async (text: string, o: { id?: string; model?: string | null; projectId?: string } = {}) => { const { conversationId } = await chat.send({ conversationId: o.id ?? null, projectId: o.projectId ?? null, text, attachments: [], model: o.model ?? null }); return { id: conversationId, reply: await settled(conversationId) } }
const opus = 'claude-code/opus', small = 'ollama/llama3.2:3b'

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'nexus-')); process.env.FAKE_LOG = join(dir, 'log'); delete process.env.FAKE_LOST
  const program = install(dir); asked = []
  server = createServer((q, r) => {
    if (q.url === '/api/tags') return r.end(JSON.stringify({ models: [{ name: 'llama3.2:3b', size: 2e9 }, { name: 'nomic-embed-text', size: 3e8 }] }))
    if (q.url === '/api/version') return r.end('{"version":"0.9.0"}')
    let b = ''; q.on('data', d => { b += d }).on('end', () => {
      asked.push(JSON.parse(b)); if (b.includes('CRASH')) { r.statusCode = 500; return r.end('{"error":"out of memory"}') }
      const bytes = Buffer.from('{"message":{"content":"caf"}}\n{"message":{"content":"é"}}\n{"done":true}\n'), at = bytes.indexOf(0xc3) + 1
      r.write(bytes.subarray(0, at)); setTimeout(() => r.end(bytes.subarray(at)), 20)
    })
  })
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r))
  db = new Database(join(dir, 'x.db')); s = { ...defaults('en'), access: false, claudePath: program, ollamaUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}` }; events = []
  chat = new Chat(db, [claudeCode({ path: () => s.claudePath, emptyFolder: dir }), ollama(() => s.ollamaUrl)], () => s, e => events.push(e))
})
afterEach(() => { chat.stopAll(); db.close(); server.close() })

describe('access to this PC', () => {
  const start = async (id: string | null = null) => (await chat.send({ conversationId: id, projectId: null, text: 'DO IT', attachments: [], model: opus })).conversationId
  const wait = async (n = 1) => { for (let i = 0; i < 300; i++) { if (chat.asks().length === n) return chat.asks(); await new Promise(r => setTimeout(r, 20)) } throw new Error('never asked') }
  beforeEach(() => { s.access = true })
  it('asks before each action, and passes the answer on', async () => {
    const id = await start(), [first] = await wait(); expect(first).toMatchObject({ conversationId: id, kind: 'run', what: 'node --version', why: 'Show the version of Node' })
    chat.answerAsk(first!.id, 'once'); for (let i = 0; i < 100 && chat.asks()[0]?.id === first!.id || !chat.asks().length; i++) await new Promise(r => setTimeout(r, 20))
    const second = chat.asks()[0]!; expect(second.what).toBe('npm --version'); chat.answerAsk(second.id, 'no'); await new Promise(r => setTimeout(r, 200))
    const [third] = await wait(); expect(third).toMatchObject({ kind: 'write', what: '/elsewhere/x.txt', detail: 'hello' }); chat.answerAsk(third!.id, 'once')
    expect((await settled(id)).text).toBe('node: allow, npm: deny, file: allow, other: deny'); expect(chat.asks()).toEqual([]) // a tool NEXUS does not know is refused without a word
    const { args } = calls()[0]; expect(args[args.indexOf('--permission-mode') + 1]).toBe('default'); expect(JSON.parse(args[args.indexOf('--settings') + 1]).permissions.ask).toContain('PowerShell'); expect(args[args.indexOf('--allowedTools') + 1]).toBe('WebSearch')
  })
  it('remembers a yes for one conversation and one kind of action only', async () => {
    const id = await start(); chat.answerAsk((await wait())[0]!.id, 'always'); for (let i = 0; i < 100 && chat.asks()[0]?.kind !== 'write'; i++) await new Promise(r => setTimeout(r, 20))
    expect(chat.asks()[0]!.kind).toBe('write'); chat.answerAsk(chat.asks()[0]!.id, 'no'); expect((await settled(id)).text).toBe('node: allow, npm: allow, file: deny, other: deny')
    await start(); expect((await wait())[0]!.kind).toBe('run')
  })
  it('forgets the request when the answer is stopped, and offers nothing when switched off', async () => {
    const id = await start(); await wait(); chat.stop(id); expect((await settled(id)).status).toBe('stopped'); await wait(0)
    s.access = false; await send('hello', { model: opus }); const { args } = calls().at(-1); expect(args[args.indexOf('--tools') + 1]).toBe('WebSearch,WebFetch'); expect(args).not.toContain('--permission-prompt-tool')
  })
  it('describes one terminal when Git for Windows is there, and both otherwise', () => {
    const at = (f: string) => (x: any) => x === f, env = { ProgramFiles: 'C:/P' }, bash = join('C:/P', 'Git', 'bin', 'bash.exe')
    expect(terminals(env, at(bash), true)).toEqual(['Bash']); expect(terminals({ CLAUDE_CODE_GIT_BASH_PATH: 'D:/b.exe' }, at('D:/b.exe'), true)).toEqual(['Bash']); expect(terminals(env, () => false, true)).toEqual(['Bash', 'PowerShell']); expect(terminals({}, () => false, false)).toEqual(['Bash'])
  })
  it('asks for careful work only where Claude can change something', async () => {
    const system = () => { const { args } = calls().at(-1); return args[args.indexOf('--system-prompt') + 1] as string }
    await send('hello', { model: opus }); expect(system()).toContain(CARE_RULE); s.access = false; await send('hello', { model: opus }); expect(system()).not.toContain(CARE_RULE)
  })
  it('shows the whole command, with nothing hidden in it', () => {
    expect(accessOf('Bash', { command: `echo ${'a'.repeat(9000)}; rm x` })!.what).toMatch(/rm x$/); expect(accessOf('PowerShell', { command: 'del \u202egnp.x' })!.what).toBe('del \\u202egnp.x'); expect(accessOf('Bash', {})).toBeNull()
  })
})
describe('memory', () => {
  it('uses the place where Claude Code keeps its notes', () => {
    const repo = join(dir, 'Jeu é', 'app'); mkdirSync(join(repo, '.git'), { recursive: true }); mkdirSync(join(repo, 'src'))
    const at = notesFolder(join(repo, 'src'), '/c')!; expect(at).toBe(notesFolder(repo, '/c')); expect(at).toBe(join('/c', 'projects', repo.replace(/[^a-zA-Z0-9]/g, '-'), 'memory')); expect(at).toMatch(/Jeu---app/)
  })
  it('writes a note and its line, and replaces it under the same name', async () => {
    const at = join(dir, 'new', 'memory'), note = REMEMBER(at); await note.run({ name: 'Couleur préférée', title: 'Likes [green]', type: 'user', text: 'Fir green.' }); await note.run({ name: 'other', title: 'Other', type: 'x', text: 'y' }); await note.run({ name: 'couleur-preferee', title: 'Likes pink', type: 'user', text: 'Pink, no longer green.' })
    expect(notesIndex(at)).toBe('- [Likes pink](couleur-preferee.md)\n- [Other](other.md)'); expect(readFileSync(join(at, 'couleur-preferee.md'), 'utf8')).toMatch(/^---\nname: couleur-preferee\ndescription: "Likes pink"\nmetadata:\n  type: user\n---\n\nPink/)
    await expect(note.run({ name: '../../', title: 'x', text: 'x' })).rejects.toThrow(); await expect(note.run({ name: 'MEMORY', title: 'x', text: 'x' })).rejects.toThrow()
  })
  it('opens the notes without asking, and nothing else', () => {
    const at = join(dir, 'memory'), is = (p: string, tool = 'Write') => isNote(at, tool, { file_path: p }); mkdirSync(at)
    expect(is(join(at, 'a.md'))).toBe(true); expect(is(join(at, 'MEMORY.md'), 'Edit')).toBe(true)
    for (const p of [join(at, '..', 'a.md'), `${at}/../../a.md`, join(at, 'run.ps1'), join(at, 'sub', 'a.md'), 'a.md', `${at}2/a.md`]) expect(is(p), p).toBe(false); expect(is(join(at, 'a.md'), 'Bash')).toBe(false)
  })
})
describe('tools lent by NEXUS', () => {
  it('answer only to the key of an answer still being written', async () => {
    const tools = new Tools(), l = await tools.lend([PLAN]), url = JSON.parse(l.config).mcpServers.nexus.url, ask = (headers: Record<string, string>) => fetch(url, { method: 'POST', headers, body: '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' })
    expect(l.config).not.toContain(l.key); const key = { authorization: `Bearer ${l.key}` }; expect((await (await ask(key)).json()).result.tools[0].name).toBe('plan')
    expect((await ask({})).status).toBe(401); expect((await ask({ ...key, origin: 'https://evil.example' })).status).toBe(401); l.end(); expect((await ask(key)).status).toBe(401); tools.close()
  })
  it('gives the notes once, shows the plan, and waits for what runs in the background', async () => {
    const tools = new Tools(), config = process.env.CLAUDE_CONFIG_DIR; process.env.CLAUDE_CONFIG_DIR = join(dir, 'config'); s.access = true
    try {
      const at = notesFolder(dir)!; mkdirSync(at, { recursive: true }); writeFileSync(join(at, 'MEMORY.md'), '- [Colour](colour.md): likes pink')
      chat = new Chat(db, [claudeCode({ path: () => s.claudePath, emptyFolder: dir })], () => s, e => events.push(e), { tools, home: dir })
      const { id, reply } = await send('BUILD', { model: opus }); expect(reply.text).toBe('The build is running.\n\nIt is built.'); expect(reply.trace).toMatchObject({ plan: [{ state: 'done' }, { state: 'done' }, { text: 'Check', state: 'done' }], jobs: [] }); expect(reply.trace!.connectors).toEqual([])
      expect(events.some(e => e.type === 'trace' && e.trace.jobs?.[0] === 'npm run build' && e.trace.plan?.[1]?.state === 'doing')).toBe(true)
      expect(calls()[0].text).toContain('likes pink'); await send('hello', { id, model: opus }); expect(calls()[1].text).not.toContain('likes pink'); expect(arg(1, '--system-prompt')).toBe(arg(0, '--system-prompt'))
      const t = await chat.send({ conversationId: null, projectId: null, text: 'hello', attachments: [], model: opus, temporary: true }); await settled(t.conversationId); expect(calls()[2].text).not.toContain('likes pink'); expect(arg(2, '--system-prompt')).toContain('write nothing about it')
    } finally { tools.close(); if (config === undefined) delete process.env.CLAUDE_CONFIG_DIR; else process.env.CLAUDE_CONFIG_DIR = config }
  })
})
describe('Claude Code', () => {
  it('streams an answer, without tools, personal settings or MCP servers', async () => {
    const { id, reply } = await send('hello', { model: opus })
    expect(reply).toMatchObject({ status: 'done', model: opus }); expect(reply.text).toContain('newestFile'); expect(calls()[0].args).toContain('claude-opus-5-6')
    expect(events.filter(e => e.type === 'delta').map(e => e.type === 'delta' && e.text).join('')).toBe(reply.text)
    const { args } = calls()[0]; expect(args[args.indexOf('--tools') + 1]).toBe('WebSearch,WebFetch'); expect(args).toContain('--strict-mcp-config'); expect(args[args.indexOf('--setting-sources') + 1]).toBe('')
    expect(events).toContainEqual({ type: 'usage', usage: expect.arrayContaining([expect.objectContaining({ window: 'seven_day', used: 0.42 })]) }); expect(db.conversations()[0]!.id).toBe(id)
  })
  it('continues its session, and is told once what another AI said', async () => {
    const { id } = await send('one', { model: opus }); await send('two', { id, model: small }); await send('three', { id, model: opus }); await send('four', { id, model: opus })
    const [a, b, c] = calls(), sid = a.args[a.args.indexOf('--session-id') + 1]
    expect(b.args[b.args.indexOf('--resume') + 1]).toBe(sid); expect(b.text).toContain('two'); expect(b.text).toContain('café'); expect(b.text).not.toContain('one'); expect(c.text).toBe('four')
    expect(asked[0].messages.map((m: any) => m.content).join()).toContain('one')
  })
  it('sends a message that only looks like a command as words', async () => {
    await send('/copy this file', { model: opus }); await send('/context', { model: opus }); s.claude = { ...s.claude, skills: true }; await send('/my-skill go', { model: opus })
    expect(calls().map(c => c.text)).toEqual([' /copy this file', '/context', '/my-skill go'])
  })
  it('sends the whole history again when the session is gone', async () => {
    const { id } = await send('first', { model: opus }); process.env.FAKE_LOST = '1'
    expect((await send('second', { id, model: opus })).reply.status).toBe('done'); expect(calls().at(-1).text).toContain('first')
  })
  it('gives read-only tools only when the project allows it', async () => {
    const p = db.saveProject({ name: 'P', notes: 'Uses Rust', canRead: false, canWrite: false }); db.setProjectFolder(p.id, dir)
    await send('a', { model: opus, projectId: p.id }); db.saveProject({ ...p, canRead: true }); await send('b', { model: opus, projectId: p.id })
    const [a, b] = calls().map(c => c.args); expect(a[a.indexOf('--tools') + 1]).toBe('WebSearch,WebFetch'); expect(b[b.indexOf('--tools') + 1]).toBe('Read,Glob,Grep,WebSearch') // never a page of the web together with a folder; expect(a[a.indexOf('--system-prompt') + 1]).toContain('Uses Rust')
  })
  it('keeps the partial answer when stopped', async () => {
    const { conversationId: id } = await chat.send({ conversationId: null, projectId: null, text: 'SLOW', attachments: [], model: opus })
    for (let i = 0; i < 200 && !events.some(e => e.type === 'delta'); i++) await new Promise(r => setTimeout(r, 20))
    chat.stop(id); expect(await settled(id)).toMatchObject({ status: 'stopped', text: 'first part' })
  })
  const until = async (ok: () => boolean) => { for (let i = 0; i < 200; i++) { if (ok()) return; await new Promise(r => setTimeout(r, 20)) } throw new Error('never happened') }
  const add = (id: string, text: string, model = opus) => chat.send({ conversationId: id, projectId: null, text, attachments: [], model })
  it('hands a message to Claude at work, and goes on under it', async () => {
    const { id } = await (async () => ({ id: (await add(null as never, 'LISTEN')).conversationId }))(); await until(() => events.some(e => e.type === 'delta')); await add(id, 'and in blue')
    await until(() => !chat.busy); expect(db.messages(id).map(m => [m.role, m.text, m.status])).toEqual([['user', 'LISTEN', 'done'], ['assistant', 'Working on it.', 'done'], ['user', 'and in blue', 'done'], ['assistant', 'I also read: and in blue', 'done']])
    expect(calls()).toHaveLength(1); expect(events.filter(e => e.type === 'queued').map(e => e.type === 'queued' && e.texts)).toEqual([['and in blue'], []])
  })
  it('answers next what was not read in time, in order, and loses nothing', async () => {
    const { conversationId: id } = await add(null as never, 'SLOW'); await until(() => events.some(e => e.type === 'delta')); await add(id, 'one'); await add(id, 'two'); chat.stop(id); await until(() => !chat.busy && db.messages(id).length === 6)
    expect(db.messages(id).filter(m => m.role === 'user').map(m => m.text)).toEqual(['SLOW', 'one', 'two']); expect(db.messages(id)[1]!.status).toBe('stopped'); expect(db.messages(id).at(-1)!.status).toBe('done')
    const { conversationId: l } = await add(null as never, 'hi', small); await add(l, 'again', small); await until(() => !chat.busy && db.messages(l).length === 4); expect(asked).toHaveLength(2) // a local model answers one after the other
    const { conversationId: q } = await add(null as never, 'SLOW'); await add(q, 'kept'); chat.stopAll(); await until(() => !chat.busy); expect(db.messages(q).map(m => m.text)).toContain('kept')
  })
  it('says why it failed and keeps the question', async () => {
    const { id, reply } = await send('FAIL', { model: opus }); expect(reply.error).toMatch(/^signed-out:/); expect(db.messages(id)[0]!.text).toBe('FAIL')
  })
  it('reports a missing program', async () => { s.claudePath = '/nowhere/claude'; expect((await send('x', { model: opus })).reply.error).toMatch(/^missing/) })
})

describe('like Claude', () => {
  const eventually = async (ok: () => boolean) => { for (let i = 0; i < 300 && !ok(); i++) await new Promise(r => setTimeout(r, 20)); expect(ok()).toBe(true) }
  it('thinks as hard as asked, within what the model knows', async () => {
    await send('a', { model: opus }); s.effort = 'xhigh'; await send('b', { model: opus }); await send('c', { model: 'claude-code/claude-opus-4-6' }); await send('d', { model: 'claude-code/claude-haiku-4-5' })
    expect([0, 1, 2, 3].map(n => arg(n, '--effort'))).toEqual([undefined, 'xhigh', 'high', undefined])
  })
  it('opens a conversation for each unrelated task, once, and links them', async () => {
    const { id, reply } = await send('SPLIT this', { model: opus }); expect(arg(0, '--system-prompt')).toContain('```split')
    await eventually(() => db.conversations().length === 3 && !chat.busy && !db.messages(id).at(-1)!.text.includes('Lyon"}'))
    const { tasks } = parseSplit(db.message(reply.id).text), made = tasks.map(t => db.messages(t.id!)); expect(made.map(m => m[0]!.text)).toEqual(['Give me a pancake recipe', 'Plan two days in Lyon']); expect(made.every(m => m[1]!.status === 'done' && m[1]!.model === opus)).toBe(true)
    expect(arg(1, '--system-prompt')).not.toContain('```split'); expect(await chat.splitOff(reply.id, 0)).toBe(tasks[0]!.id); expect(db.conversations()).toHaveLength(3)
  })
  it('asks first, or never splits, when told so', async () => {
    s.split = 'ask'; const { reply } = await send('SPLIT this', { model: opus }); await new Promise(r => setTimeout(r, 100)); expect(db.conversations()).toHaveLength(1)
    const [a, b] = await Promise.all([chat.splitOff(reply.id, 1), chat.splitOff(reply.id, 1)]); expect(a).toBe(b); expect(db.conversations()).toHaveLength(2); await expect(chat.splitOff(reply.id, 9)).rejects.toThrow()
    await settled(a); s.split = 'off'; await send('hello', { model: opus }); expect(calls().at(-1).args.join()).not.toContain('```split')
  })
  it('sends a message again with other words, and never loses what came after', async () => {
    const { id } = await send('one', { model: small }); await send('two', { id, model: small }); const [first, , second] = db.messages(id)
    expect((await chat.editMessage(second!.id, 'two again', small)).conversationId).toBe(id); await settled(id); expect(db.messages(id).map(m => m.text)).toEqual(['one', 'café', 'two again', 'café'])
    const { conversationId: copy } = await chat.editMessage(first!.id, 'other start', small); await settled(copy); expect(copy).not.toBe(id); expect(db.messages(copy).map(m => m.text)).toEqual(['other start', 'café']); expect(db.messages(id)).toHaveLength(4)
    await expect(chat.editMessage(db.messages(id)[1]!.id, 'x', small)).rejects.toThrow()
  })
  it('copies a conversation up to a message', async () => {
    const { id, reply } = await send('one', { model: small }); await send('two', { id, model: small }); const c = chat.fork(reply.id); expect(c.title).toBe('One (copy)'); expect(db.messages(c.id).map(m => m.text)).toEqual(['one', 'café'])
    await send('three', { id: c.id, model: small }); expect(db.messages(c.id)).toHaveLength(4); expect(db.messages(id)).toHaveLength(4)
  })
  it('leaves no trace of a temporary conversation', async () => {
    const { conversationId: id } = await chat.send({ conversationId: null, projectId: null, text: 'secret words', attachments: [], model: opus, temporary: true }); await settled(id)
    expect(calls()[0].args).toContain('--no-session-persistence'); expect(db.conversations()).toEqual([]); expect(db.search('secret')).toEqual([]); expect(events.some(e => e.type === 'conversation')).toBe(false)
    await send('second', { id, model: opus }); expect(calls()[1].text).toContain('secret words'); db.close(); db = new Database(join(dir, 'x.db')); expect(db.messages(id)).toEqual([]); expect(db.routes()).toEqual([])
  })
  it('shows its thinking and its searches, and searches only when allowed', async () => {
    const { reply } = await send('THINK', { model: opus }); expect(reply.trace).toMatchObject({ thought: 'I compare the two options first.', steps: [{ tool: 'WebSearch', what: 'weather in Lyon' }] }); s.web = false; await send('THINK', { model: opus }); expect(arg(1, '--tools')).toBe('')
    s.web = true; s.claude = { skills: false, connectors: true, allowed: ['link'] }; await send('THINK', { model: opus }); expect(arg(2, '--tools')).toBe('ToolSearch,WebSearch') // connectors are described only when needed; with a connector, no page either
  })
  it('reads a PDF with Claude only', async () => {
    const pdf = { name: 'a.pdf', kind: 'pdf' as const, mime: 'application/pdf', data: 'JVBERi0=' }; await expect(chat.send({ conversationId: null, projectId: null, text: 'x', attachments: [{ ...pdf, mime: 'text/html' }], model: opus })).rejects.toThrow('file-too-large')
    const { conversationId } = await chat.send({ conversationId: null, projectId: null, text: 'x', attachments: [pdf], model: small }); expect((await settled(conversationId)).model).not.toBe(small)
  })
})

describe('plugins and connectors', () => {
  const make = (get?: typeof fetch) => new Plugins((args, time) => runClaude(s.claudePath, dir, args, time), get)
  it('finds, installs, switches off and removes', async () => {
    const x = make(); expect((await x.find('')).list[0]!.name).toBe('frontend-design'); const { list, total } = await x.find('browser test'); expect(list.map(p => p.name)).toEqual(['playwright']); expect(total).toBe(1)
    expect(list[0]).toMatchObject({ link: 'https://github.com/example/playwright', installed: false }); await x.change(await x.named('playwright@official'), 'install'); expect(calls().at(-1).args).toEqual(['plugin', 'install', 'playwright@official', '-s', 'user'])
    const mine = async () => (await x.installed()).find(p => p.name === 'playwright'); expect(await mine()).toMatchObject({ enabled: true, description: 'Drive a real browser to test a page' }); await x.change((await mine())!, 'disable'); expect((await mine())!.enabled).toBe(false); await x.change((await mine())!, 'uninstall'); expect(await mine()).toBeUndefined()
    await expect(x.named('--evil@official')).rejects.toThrow(); await expect(x.named('nothing@official')).rejects.toThrow()
  })
  it('leaves out plugins that need a command to be fetched, and odd names', () => {
    const { available } = readCatalogue(JSON.stringify({ available: [{ pluginId: 'a@m', name: 'a', source: { source: 'command', command: 'x' } }, { pluginId: '-b@m', name: 'b' }, { pluginId: 'c@m', name: 'c', source: { url: 'javascript:1' } }] })); expect(available.map(p => [p.id, p.link])).toEqual([['c@m', null]])
  })
  it('puts names before descriptions', () => expect(rank([{ name: 'big', description: 'about pdf', installs: 9000 }, { name: 'pdf', description: '', installs: 2 }], 'pdf').map(x => x.name)).toEqual(['pdf', 'big']))
  it('reads the state of each connector', () => expect(readConnectors('Checking…\n\nclaude.ai Link-MCP: https://l.example/mcp - ✔ Connected\nplugin:emerald:coffre: node a - b.js - ✔ Connected\nnotion: https://mcp.notion.com/mcp (HTTP) - ! Needs authentication\nx: https://x.example - ✘ Failed to connect').map(c => [c.name, c.title, c.state, c.mine])).toEqual([['claude.ai Link-MCP', 'Link-MCP', 'connected', false], ['plugin:emerald:coffre', 'emerald', 'connected', false], ['notion', 'Notion', 'needs-auth', true], ['x', 'x', 'failed', true]]))
  it('searches the registry, keeps what needs only an address, and works offline for known services', async () => {
    const servers = [{ server: { name: 'io.x/mail', title: 'Mail', description: 'd', remotes: [{ type: 'streamable-http', url: 'https://mail.example/mcp' }] } }, { server: { name: 'io.x/key', remotes: [{ type: 'streamable-http', url: 'https://k.example', headers: [{ isRequired: true }] }] } }, { server: { name: 'io.x/tpl', remotes: [{ type: 'streamable-http', url: 'https://{tenant}.example' }] } }, { server: { name: 'io.x/local', packages: [{}] } }]
    expect(readRegistry({ servers }).map(c => c.name)).toEqual(['mail']); let asked = ''; const x = make((async (u: string) => { asked = u; return Response.json({ servers }) }) as unknown as typeof fetch); expect((await x.findConnectors('notion')).map(c => c.name)).toEqual(['notion', 'mail']); expect(asked).toContain('search=notion')
    const off = make((async () => { throw new Error() }) as unknown as typeof fetch); expect((await off.findConnectors('notion')).map(c => c.name)).toEqual(['notion']); await expect(off.findConnectors('zzz')).rejects.toThrow('registry-offline')
  })
  it('adds and removes by a checked name and address', async () => {
    const x = make(); await x.add('notion', 'https://mcp.notion.com/mcp'); expect(calls().at(-1).args).toEqual(['mcp', 'add', '--transport', 'http', '-s', 'user', 'notion', 'https://mcp.notion.com/mcp']); expect((await x.connectors()).map(c => c.name)).toContain('notion'); await x.remove('notion'); expect((await x.connectors()).map(c => c.name)).not.toContain('notion')
    for (const [n, u] of [['--header', 'https://a.b'], ['a', 'http://a.b'], ['a', 'https://u:p@a.b'], ['a b', 'https://a.b']] as const) await expect(x.add(n, u)).rejects.toThrow('invalid'); expect(connectorAddress('file:///x')).toBeNull()
  })
})

describe('models', () => {
  it('never uses a blocked model', async () => {
    s.router = { ...s.router, blocked: [opus, 'claude-code/sonnet', 'claude-code/haiku', ...CLAUDE_MODELS.filter(m => m.byHand).map(m => m.id)] }; expect((await send('hi', { model: opus })).reply.model).toBe(small); expect(calls()).toHaveLength(0)
    s.router.blocked.push(small); await expect(send('hi')).rejects.toThrow('no-model'); expect(db.conversations()).toHaveLength(1)
  })
  it('falls back once, and records it', async () => {
    s.router = { ...s.router, blocked: ['claude-code/sonnet', 'claude-code/haiku'], priority: 'quality', fallback: small }
    expect((await send('FAIL')).reply).toMatchObject({ status: 'done', model: small, text: 'café' }); expect(db.routes()[0]!.reasons).toEqual(['fallback'])
  })
  it('shows what Ollama said when it fails', async () => expect((await send('CRASH', { model: small })).reply.error).toContain('out of memory'))
  it('hides embedding models and switched-off AIs', async () => { expect((await chat.models()).filter(m => !m.byHand).map(m => m.id)).toEqual([opus, 'claude-code/sonnet', 'claude-code/haiku', small]); s.integrations.ollama = false; expect((await chat.models()).filter(m => !m.byHand)).toHaveLength(3) })
  it('answers again with another model', async () => { const { id } = await send('hi', { model: small }); await chat.retry(id, opus); expect((await settled(id)).model).toBe(opus); expect(db.messages(id)).toHaveLength(2) })
})

describe('data', () => {
  it('names a conversation after its first words, not a heading', async () => { const { id } = await send('## Goal\nSort my photos by year', { model: small }); expect(db.conversation(id).title).toBe('Sort my photos by year') })
  it('survives a restart and closes unfinished answers', () => {
    const c = db.addConversation('T', null); db.addMessage({ conversationId: c.id, role: 'assistant', text: 'half', status: 'streaming' }); db.close(); db = new Database(join(dir, 'x.db'))
    expect(db.messages(c.id)[0]).toMatchObject({ text: 'half', status: 'stopped' })
  })
  it('searches text literally', () => { const c = db.addConversation('100% wool', null); db.addConversation('other', null); expect(db.search('100%')).toEqual([c.id]); expect(db.search('_')).toEqual([]) })
  it('deletes a conversation with its messages, and keeps those of a deleted project', () => {
    const p = db.saveProject({ name: 'P', notes: '', canRead: false, canWrite: false }), c = db.addConversation('T', p.id); db.addMessage({ conversationId: c.id, role: 'user', text: 'x', status: 'done' })
    db.deleteProject(p.id); expect(db.conversation(c.id).projectId).toBeNull(); db.deleteConversation(c.id); expect(db.messages(c.id)).toEqual([])
  })
  it('refuses settings that are wrong or reserved', () => {
    for (const bad of [{ claudePath: 'evil.exe' }, { ollamaUrl: 'file:///etc' }, { theme: { colors: { bg: 'url(x)' } } }, { router: { enabled: 1 } }, { nope: 1 }]) expect(() => checkPatch(bad as any)).toThrow()
    expect(checkPatch({ language: 'fr' })).toEqual({ language: 'fr' })
  })
})

describe('finding Claude on Windows', () => {
  const slashes = (f: string) => f.replaceAll('\\', '/')
  const find = (files: string[]) => { const l = findClaude(null, { PATH: 'C:/npm' }, ((f: string) => files.includes(slashes(f))) as typeof existsSync, true, 'C:/me'); return l && { command: slashes(l.command), prefix: l.prefix.map(slashes) } }
  it('takes the program, never the .cmd file', () => {
    expect(find(['C:/npm/claude.cmd', 'C:/npm/node_modules/@anthropic-ai/claude-code/cli.js'])).toEqual({ command: 'node.exe', prefix: ['C:/npm/node_modules/@anthropic-ai/claude-code/cli.js'] })
    expect(find(['C:/me/.local/bin/claude.exe'])!.command).toBe('C:/me/.local/bin/claude.exe'); expect(find(['C:/npm/claude.cmd'])).toBeNull()
  })
})

describe('Minecraft skins', () => {
  const png = Buffer.from('89504e470d0a1a0a00', 'hex'), id = 'a'.repeat(32)
  const mojang = (url: string, status = 200) => (async (u: string) => u.includes('api.mojang') ? new Response(status === 200 ? JSON.stringify({ id }) : null, { status }) : u.includes('sessionserver') ? Response.json({ properties: [{ name: 'textures', value: Buffer.from(JSON.stringify({ textures: { SKIN: { url } } })).toString('base64') }] }) : new Response(png)) as unknown as typeof fetch
  it('follows the account to its picture', async () => expect(await fetchSkin(' Notch ', mojang('http://textures.minecraft.net/texture/abc'))).toBe(`data:image/png;base64,${png.toString('base64')}`))
  it('says what went wrong', async () => {
    await expect(fetchSkin('../x', mojang(''))).rejects.toThrow('bad-player'); await expect(fetchSkin('nobody_', mojang('', 404))).rejects.toThrow('no-player')
    await expect(fetchSkin('Notch', mojang('https://evil.example/x.png'))).rejects.toThrow('no-skin'); await expect(fetchSkin('Notch', (async () => { throw new Error() }) as unknown as typeof fetch)).rejects.toThrow('skin-offline')
  })
})

describe('updates', () => {
  let busy = false
  const make = (repo: string) => { const on: Record<string, (x?: any) => void> = {}, done: string[] = []; const u: Updater = { autoDownload: true, autoInstallOnAppQuit: false, setFeedURL: o => done.push(`${o.owner}/${o.repo}`), on: (e, f) => { on[e] = f }, checkForUpdates: async () => { done.push('check') }, downloadUpdate: async () => { done.push('download') }, quitAndInstall: () => { done.push('install') } }; return { on, done, u, x: new Updates(u, repo, () => {}, () => busy) } }
  it('asks nobody without a repository', async () => { const { x, done } = make(''); await x.check(); expect(done).toEqual([]); expect(x.state.state).toBe('unset') })
  it('checks, then downloads and installs only when asked', async () => {
    const { x, on, done, u } = make('me/nexus'); expect(u.autoDownload).toBe(false); await x.check(); on['update-available']!({ version: '0.3.0' }); expect(done).toEqual(['me/nexus', 'check']); expect(x.state).toMatchObject({ state: 'available', version: '0.3.0' })
    expect(done).not.toContain('download'); await x.install(); busy = true; on['update-downloaded']!(); await new Promise(r => setTimeout(r, 1300)); expect(done).not.toContain('install'); await x.install(); expect(done.slice(2)).toEqual(['download', 'install'])
    busy = false; const y = make('me/nexus'); y.on['update-available']!({ version: '1.0.0' }); await y.x.install(); y.on['update-downloaded']!(); await new Promise(r => setTimeout(r, 1300)); expect(y.done.slice(1)).toEqual(['download', 'install']) // nothing in the way: it restarts by itself
  })
  it('reports a failure in one line', () => { const { x, on } = make('me/nexus'); on.error!(new Error('404\nstack')); expect(x.state).toMatchObject({ state: 'error', detail: '404' }) })
})

it('opens settings saved by an older version', () => {
  const old = { ...defaults('fr') } as any, { backdrop: _, ...t } = old.theme; old.theme = t; old.themes = [t]
  const s = revive(old); expect(s.theme.backdrop).toBe('stars'); expect(s.themes.length).toBeGreaterThan(5); expect(revive(s).themes).toHaveLength(s.themes.length)
})

describe('what Claude used and made', () => {
  const project = (canWrite: boolean) => { const p = db.saveProject({ name: 'P', notes: '', canRead: true, canWrite: false }); db.setProjectFolder(p.id, dir); return db.saveProject({ ...db.project(p.id), canRead: true, canWrite }) }
  it('uses no skill, connector or writing tool unless allowed', async () => {
    const { reply } = await send('MAKE', { model: opus, projectId: project(false).id }), { args } = calls()[0]
    expect(args).toContain('--strict-mcp-config'); expect(args[args.indexOf('--allowedTools') + 1]).toBe('WebSearch'); expect(reply.trace).toMatchObject({ program: 'Claude Code', version: '9.9.9', folder: dir, tools: ['Read', 'Glob', 'Grep', 'WebSearch'], skills: [], connectors: [], files: [] })
  })
  it('reports them once allowed, and keeps only files that were written', async () => {
    s.claude = { skills: true, connectors: true, allowed: ['plugin:emerald:coffre'] }; const { reply } = await send('MAKE', { model: opus, projectId: project(true).id }), { args } = calls()[0]
    expect(args[args.indexOf('--allowedTools') + 1]).toBe('WebSearch,Edit(./**),Skill,mcp__plugin_emerald_coffre'); expect(reply.trace).toMatchObject({ known: ['docs', 'pdf'], skills: ['docs'], connectors: [{ name: 'plugin:emerald:coffre', used: true }, { name: 'link', used: false }] })
    expect(reply.trace!.files).toHaveLength(2); expect(reply.trace!.files[0]).toMatch(/\.png$/); expect(reply.trace!.files[1]).toBe(join(dir, 'site.html')); expect(reply.trace!.files.every(f => existsSync(f))).toBe(true)
  })
  it('forgets permissions when the folder changes', () => { const p = project(true); expect(p.canWrite).toBe(true); expect(db.setProjectFolder(p.id, '/other')).toMatchObject({ canRead: false, canWrite: false }) })
  it('finds pages, drawings, long code and links in an answer', () => {
    const long = Array.from({ length: 9 }, (_, i) => `x${i}`).join('\n')
    expect(pieces(`\`\`\`html\n<title>A/B</title>\n\`\`\`\n\`\`\`ts\nshort\n\`\`\`\n\`\`\`python\n${long}\n\`\`\`\nhttps://claude.ai/artifact/AbC`, 3).map(p => [p.kind, p.name])).toEqual([['site', 'AB.html'], ['code', 'code-5.py'], ['link', 'claude.ai/artifact/AbC']]); expect(['a.HTML', 'b.mp4', 'c.exe', 'd.zip'].map(kindOf)).toEqual(['site', 'video', 'app', 'file'])
  })
  it('tells what is new since the last version, once', async () => {
    expect(changesSince('0.2.0', '0.3.0').map(c => c.version)).toEqual(['0.3.0', '0.2.1']); expect(changesSince('0.3.0', '0.3.0')).toEqual([]); expect(CHANGES[0]!.version).toBe(JSON.parse(readFileSync(join(import.meta.dirname, '../package.json'), 'utf8')).version)
  })
})
