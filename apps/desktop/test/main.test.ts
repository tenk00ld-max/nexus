import { CLAUDE_MODELS } from '@nexus/core'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { ChatEvent, Settings } from '../src/shared/api.ts'
import { Chat } from '../src/main/chat.ts'
import { claudeCode, findClaude } from '../src/main/claude-code.ts'
import { Database } from '../src/main/db.ts'
import { ollama } from '../src/main/ollama.ts'
import { changesSince, CHANGES } from '../src/shared/changes.ts'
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
  db = new Database(join(dir, 'x.db')); s = { ...defaults('en'), claudePath: program, ollamaUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}` }; events = []
  chat = new Chat(db, [claudeCode({ path: () => s.claudePath, emptyFolder: dir }), ollama(() => s.ollamaUrl)], () => s, e => events.push(e))
})
afterEach(() => { chat.stopAll(); db.close(); server.close() })

describe('Claude Code', () => {
  it('streams an answer, without tools, personal settings or MCP servers', async () => {
    const { id, reply } = await send('hello', { model: opus })
    expect(reply).toMatchObject({ status: 'done', model: opus }); expect(reply.text).toContain('newestFile'); expect(calls()[0].args).toContain('claude-opus-5-6')
    expect(events.filter(e => e.type === 'delta').map(e => e.type === 'delta' && e.text).join('')).toBe(reply.text)
    const { args } = calls()[0]; expect(args[args.indexOf('--tools') + 1]).toBe(''); expect(args).toContain('--strict-mcp-config'); expect(args[args.indexOf('--setting-sources') + 1]).toBe('')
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
    const [a, b] = calls().map(c => c.args); expect(a[a.indexOf('--tools') + 1]).toBe(''); expect(b[b.indexOf('--tools') + 1]).toBe('Read,Glob,Grep'); expect(a[a.indexOf('--system-prompt') + 1]).toContain('Uses Rust')
  })
  it('keeps the partial answer when stopped', async () => {
    const { conversationId: id } = await chat.send({ conversationId: null, projectId: null, text: 'SLOW', attachments: [], model: opus })
    for (let i = 0; i < 200 && !events.some(e => e.type === 'delta'); i++) await new Promise(r => setTimeout(r, 20))
    await expect(chat.send({ conversationId: id, projectId: null, text: 'x', attachments: [], model: opus })).rejects.toThrow('busy')
    chat.stop(id); expect(await settled(id)).toMatchObject({ status: 'stopped', text: 'first part' })
  })
  it('says why it failed and keeps the question', async () => {
    const { id, reply } = await send('FAIL', { model: opus }); expect(reply.error).toMatch(/^signed-out:/); expect(db.messages(id)[0]!.text).toBe('FAIL')
  })
  it('reports a missing program', async () => { s.claudePath = '/nowhere/claude'; expect((await send('x', { model: opus })).reply.error).toMatch(/^missing/) })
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
    expect(args).toContain('--strict-mcp-config'); expect(args).not.toContain('--allowedTools'); expect(reply.trace).toMatchObject({ program: 'Claude Code', version: '9.9.9', folder: dir, tools: ['Read', 'Glob', 'Grep'], skills: [], connectors: [], files: [] })
  })
  it('reports them once allowed, and keeps only files that were written', async () => {
    s.claude = { skills: true, connectors: true, allowed: ['plugin:emerald:coffre'] }; const { reply } = await send('MAKE', { model: opus, projectId: project(true).id }), { args } = calls()[0]
    expect(args[args.indexOf('--allowedTools') + 1]).toBe('Edit(./**),Skill,mcp__plugin_emerald_coffre'); expect(reply.trace).toMatchObject({ known: ['docs', 'pdf'], skills: ['docs'], connectors: [{ name: 'plugin:emerald:coffre', used: true }, { name: 'link', used: false }] })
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
