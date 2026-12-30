import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { importClaudeHistory } from '../src/main/claude-history.ts'
import { Database } from '../src/main/db.ts'

describe('Claude Code history', () => {
  let root: string, db: Database, own: string
  beforeEach(() => { root = mkdtempSync(join(tmpdir(), 'nexus-history-')); own = join(root, 'NEXUS'); db = new Database(join(root, 'nexus.db')) })
  afterEach(() => { db.close(); rmSync(root, { recursive: true, force: true }) })
  const at = '2026-03-04T10:00:00.000Z', line = (type: string, text: string, more = {}) => ({ type, sessionId: 's1', cwd: 'C:\\work', entrypoint: 'cli', timestamp: at, uuid: `${type}${text}`, message: { role: type, content: [{ type: 'text', text }] }, ...more })
  const write = (lines: object[], id = 's1') => { const d = join(root, 'projects', 'p'); mkdirSync(d, { recursive: true }); writeFileSync(join(d, `${id}.jsonl`), lines.map(l => JSON.stringify(l)).join('\n') + '\n') }
  const run = () => importClaudeHistory(db, own, join(root, 'projects'))

  it('brings a conversation in once, with its own title and date, without machine text', async () => {
    write([line('user', '<system-reminder>You are in a scratch folder</system-reminder>'), line('user', 'salut fais une carte'), line('assistant', 'Je regarde.'), line('assistant', 'Voilà.'), line('assistant', 'secret', { isSidechain: true }), { type: 'custom-title', customTitle: 'Carte des étoiles', sessionId: 's1' }])
    expect(await run()).toBe(1); const [c] = db.conversations(); expect(c).toMatchObject({ title: 'Carte des étoiles', updatedAt: Date.parse(at) })
    expect(db.messages(c!.id).map(m => [m.role, m.text])).toEqual([['user', 'salut fais une carte'], ['assistant', 'Je regarde.\n\nVoilà.']])
    expect(await run()).toBe(0); expect(db.conversations()).toHaveLength(1)
  })
  it('follows a conversation that goes on, unless it was continued or renamed here', async () => {
    write([line('user', 'one')]); await run(); const id = db.conversations()[0]!.id; db.editConversation(id, { title: 'My name' })
    write([line('user', 'one'), line('assistant', 'two')]); expect(await run()).toBe(1); expect(db.conversations()[0]!.title).toBe('My name'); expect(db.messages(id)).toHaveLength(2)
    db.addMessage({ conversationId: id, role: 'user', text: 'here', status: 'done' }); write([line('user', 'one'), line('assistant', 'two'), line('user', 'elsewhere')]); expect(await run()).toBe(0); expect(db.messages(id).at(-1)!.text).toBe('here')
  })
  it('leaves out its own conversations', async () => {
    write([line('user', 'a', { cwd: join(own, 'chat') })]); write([line('user', 'b', { sessionId: 's2', entrypoint: 'sdk-cli' })], 's2'); expect(await run()).toBe(0); expect(db.conversations()).toEqual([])
  })
  it('puts right what 0.6.1 copied, and never brings back what was deleted', async () => {
    const raw = '<pasted_content id="1"> Make a logo</pasted_content>'; const bad = (first: string) => { const c = db.addConversation(first.slice(0, 80), null); db.addMessage({ conversationId: c.id, role: 'user', text: first, status: 'done' }); return c.id }
    const kept = bad(raw); bad('mine'); db.saveSetting('importedClaudeSessions', ['s1', 's2', 's3'])
    write([line('user', raw)]); write([line('user', 'mine', { sessionId: 's2', entrypoint: 'sdk-cli' })], 's2'); write([line('user', 'deleted by hand', { sessionId: 's3' })], 's3')
    await run(); expect(db.conversations().map(c => [c.id, c.title])).toEqual([[kept, 'Make a logo']])
  })
  it('never brings back what the person deleted, even when it goes on elsewhere', async () => {
    write([line('user', 'one')]); await run(); db.deleteConversation(db.conversations()[0]!.id)
    write([line('user', 'one'), line('assistant', 'two')]); await run(); expect(db.conversations()).toEqual([])
  })
  it('never brings back what was erased, but still takes what is new', async () => {
    write([line('user', 'one')]); await run(); db.erase(); expect(db.setting('language')).toBeUndefined()
    write([line('user', 'one'), line('assistant', 'two')]); write([line('user', 'new', { sessionId: 's2' })], 's2'); await run(); expect(db.conversations().map(c => c.title)).toEqual(['New'])
  })
  it('keeps an answer written again here', async () => {
    write([line('user', 'one'), line('assistant', 'two')]); await run(); const id = db.conversations()[0]!.id; db.deleteMessage(db.messages(id)[1]!.id)
    db.addMessage({ conversationId: id, role: 'assistant', text: 'mine', model: 'claude-code/haiku', status: 'done' }); write([line('user', 'one'), line('assistant', 'two'), line('user', 'three')]); await run(); expect(db.messages(id).at(-1)!.text).toBe('mine')
  })
  it('does nothing without Claude Code', async () => { expect(await run()).toBe(0) })
})
