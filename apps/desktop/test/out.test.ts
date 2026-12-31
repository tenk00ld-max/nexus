import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { describe, expect, it, vi } from 'vitest'
import { monthOf } from '@nexus/core'

vi.mock('electron', () => ({}))
const { gist } = await import('../src/main/small.ts'), { clean } = await import('../src/main/voice.ts'), { readPanes } = await import('../src/main/panes.ts'), { Database } = await import('../src/main/db.ts'), { checkPatch, defaults } = await import('../src/main/settings.ts')
const { isLong } = await import('../src/shared/small.ts'), { ledges } = await import('../src/renderer/src/small/ledges.ts')

describe('out of the window', () => {
  it('sums up an answer in plain words', () => { expect(gist('## Done\n\n**All** good, see [the page](https://x.y).\n```ts\nlet a\n```')).toBe('Done All good, see the page.'); expect(gist('word '.repeat(80))).toMatch(/^.{100,130}…$/) })
  it('drops what Whisper invents in silence', () => { expect(clean(" Sous-titres réalisés par la communauté d'Amara.org")).toBe(''); expect(clean('[Musique] ...')).toBe(''); expect(clean(' Ajoute les sous-titres à la vidéo. ')).toBe('Ajoute les sous-titres à la vidéo.') })
  it('lets a small card say yes only to what it shows whole', () => { expect(isLong({ what: 'npm test', detail: '' })).toBe(false); expect(isLong({ what: 'a.txt', detail: 'content' })).toBe(true); expect(isLong({ what: `echo ok${' '.repeat(300)}; rm x`, detail: '' })).toBe(true); expect(isLong({ what: 'a\n'.repeat(12), detail: '' })).toBe(true) })
  it('stands only where a window can be seen', () => {
    const [front, back] = readPanes('7 100 300 700 900 1;8 0 300 1500 1000 0;x 1 2;'); expect(front).toMatchObject({ id: '7', front: true, bare: false }); expect(back!.right).toBe(1500)
    const l = ledges([{ id: 'a', left: 400, top: 200, right: 800, bottom: 900 }, { id: 'b', left: 100, top: 500, right: 1200, bottom: 900 }, { id: 'up', left: 0, top: 0, right: 1920, bottom: 1040 }], 1920, 1040, 90)
    expect(l.map(p => [p.key, p.left, p.right])).toEqual([['a', 408, 792], ['b', 108, 392], ['b', 808, 1192], ['ground', 20, 1900]])
  })
  it('refuses keys and items it does not know', () => { expect(checkPatch({ quick: 'F9' })).toMatchObject({ quick: 'F9' }); expect(() => checkPatch({ quick: 'Alt+F4' as never })).toThrow(); expect(() => checkPatch({ buddy: { ...defaults('en').buddy, wears: { head: 'elytra' } } })).toThrow() })
})
describe('counting', () => {
  it('counts messages, keeps them after a conversation is gone, and starts from the past', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'nx-')), 'x.db'); let db = new Database(file); const p = db.saveProject({ name: 'Castle', notes: '', canRead: true, canWrite: true }), c = db.addConversation('T', p.id)
    const m = db.addMessage({ conversationId: c.id, role: 'user', text: 'one two three', status: 'done' }); db.count(m, true); expect(db.deeds()).toMatchObject([{ kind: 'sent', words: 3, spoken: true, place: `p:${p.id}` }]); expect(db.xp()).toBe(5)
    const now = monthOf(Date.now()); expect(db.month(now)).toMatchObject({ sent: 1, spoken: 1, names: { [`p:${p.id}`]: 'Castle' } }); db.deleteConversation(c.id); expect(db.xp()).toBe(5)
    // As left by 0.9.0: no table of activity yet.
    const d = db.addConversation('U', null); db.addMessage({ conversationId: d.id, role: 'user', text: 'hello', status: 'done' }); db.close(); const old = new DatabaseSync(file); const v = (old.prepare('pragma user_version').get() as { user_version: number }).user_version; old.exec(`drop table activity; pragma user_version = ${v - 1}`); old.close()
    db = new Database(file); expect(db.deeds()).toMatchObject([{ kind: 'sent', words: 1, spoken: false }]); db.erase(); expect(db.xp()).toBe(0); db.close()
  })
})
