// The parts of NEXUS that live outside its window: the buddy on the desktop, the quick bar, dictation. And what grows with time: levels and months.
import assert from 'node:assert/strict'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { DatabaseSync } from 'node:sqlite'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'

const require = createRequire(import.meta.url), pw = require('playwright'), here = import.meta.dirname, dir = mkdtempSync(join(tmpdir(), 'nexus-out-')), shots = process.env.SHOTS; if (shots) mkdirSync(shots, { recursive: true })
if (process.platform === 'win32') { const pkg = join(dir, 'node_modules/@anthropic-ai/claude-code'); mkdirSync(pkg, { recursive: true }); copyFileSync(join(here, 'fake-claude.mjs'), join(pkg, 'cli.js')); writeFileSync(join(pkg, 'package.json'), '{"type":"module"}'); writeFileSync(join(dir, 'claude.cmd'), '') }
else copyFileSync(join(here, 'fake-claude.mjs'), join(dir, 'claude'))
// NEXUS_STAY: only this test decides when NEXUS is left, and the shortcut of the PC is not taken.
const env = { ...process.env, PATH: dir + delimiter + process.env.PATH, FAKE_DELAY: '15', NEXUS_STAY: '1', CLAUDE_CONFIG_DIR: join(dir, 'claude-home'), FAKE_LOG: join(dir, 'log'), LANG: 'en_US.UTF-8' }; delete env.ELECTRON_RUN_AS_NODE; if (process.platform === 'win32') for (const k of Object.keys(env)) if (k !== 'PATH' && k.toUpperCase() === 'PATH') delete env[k]
const launch = () => pw._electron.launch({ executablePath: require('electron'), args: [join(here, '..'), '--no-sandbox', '--lang=en-US', ...(process.platform === 'win32' ? [] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']), `--user-data-dir=${join(dir, 'data')}`], env })
let app = await launch(), p = await app.firstWindow(); const errors = [], patience = process.env.CI ? 45000 : 8000
const watch = w => { w.setDefaultTimeout(patience); w.on('pageerror', e => errors.push(e.message)); w.on('console', m => { if (m.type() === 'error') errors.push(m.text()) }) }; watch(p)
const shot = async (n, w = p) => { if (shots) await w.screenshot({ path: join(shots, `${n}.png`) }) }
const step = async (name, f) => { try { await f(); console.log('ok  ', name) } catch (e) { await shot('failure').catch(() => {}); console.error('FAIL', name); throw e } }
const page = async name => { for (let i = 0; i < patience / 100; i++) { const w = app.windows().find(w => w.url().includes(name)); if (w) return w; await new Promise(r => setTimeout(r, 100)) } throw new Error(`no window ${name}`) }
const away = on => app.evaluate(({ app }, on) => { app.emit('nexus-away', {}, on) }, on), box = () => p.getByRole('textbox', { name: 'Write a message' })
const up = name => app.evaluate(({ BrowserWindow }, n) => !!BrowserWindow.getAllWindows().find(w => w.webContents.getURL().includes(n))?.isVisible(), name)
const until = async (f, what) => { for (let i = 0; i < patience / 100; i++) { if (await f()) return; await new Promise(r => setTimeout(r, 100)) } throw new Error(what) }
try {
  await step('a busy past gives a dressed buddy', async () => {
    await p.getByText('What are we working on?').waitFor(); assert.equal((await p.evaluate(() => window.nexus.progress())).level, 1); await assert.rejects(p.evaluate(async () => window.nexus.saveSettings({ buddy: { ...(await window.nexus.settings()).buddy, wears: { back: 'elytra' } } })), /locked/)
    const { id } = await p.evaluate(() => window.nexus.saveProject({ name: 'Crystal castle', notes: '', canRead: true, canWrite: true })); await app.close()
    const db = new DatabaseSync(join(dir, 'data', 'nexus.db')), add = db.prepare('insert into activity (at, kind, conversation_id, project_id, model, words, tokens, files, steps, ms, spoken) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'), now = new Date()
    for (let i = 0; i < 640; i++) { const day = 1 + Math.floor((i * 0.618 % 1) ** 1.4 * 28), at = +new Date(now.getFullYear(), now.getMonth() - 1, day, 14 + (i * 5) % 9, i % 60); add.run(at, 'sent', `c${i % 9}`, i % 3 ? id : null, null, 24, 0, 0, 0, 0, i % 12 ? 0 : 1); add.run(at + 1, 'answer', `c${i % 9}`, i % 3 ? id : null, 'claude-code/claude-opus-5-6', 160, 900, i % 4, i % 7, 40000 + i * 90, 0) }
    db.exec("delete from settings where key in ('level', 'buddy')"); db.close(); app = await launch(); p = await app.firstWindow(); watch(p)
    const [g, s] = await p.evaluate(async () => [await window.nexus.progress(), await window.nexus.settings()]); assert.ok(g.level > 15, `level ${g.level}`); assert.ok(s.buddy.wears.chest && s.buddy.wears.back)
  })
  await step('the month that ended is shown once', async () => {
    await p.getByRole('dialog').getByRole('button', { name: 'Look back' }).click(); await p.waitForTimeout(1500); await shot('month-1'); assert.equal(await p.evaluate(() => window.nexus.monthDue()), null)
    for (let i = 2; await p.getByRole('button', { name: 'Next' }).count(); i++) { await p.getByRole('button', { name: 'Next' }).click(); await p.waitForTimeout(1500); await shot(`month-${i}`) }
    const file = join(shots ?? dir, 'month-picture.png'); await app.evaluate(({ dialog }, filePath) => { dialog.showSaveDialog = async () => ({ filePath }) }, file); await p.getByRole('button', { name: 'Save the picture' }).click(); await until(() => existsSync(file), 'no picture'); const png = readFileSync(file); assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1080, 1350])
  })
  await step('the chest opens and dresses the buddy', async () => {
    await p.evaluate(() => 0); await p.keyboard.press('Escape'); await p.getByRole('button', { name: /^Menu and settings$/ }).click(); await p.getByRole('navigation', { name: 'NEXUS' }).getByRole('button', { name: 'Settings', exact: true }).click(); await p.getByRole('tab', { name: 'Buddy' }).click()
    await p.getByRole('button', { name: 'Take everything off' }).click(); await until(async () => !(await p.evaluate(() => window.nexus.settings())).buddy.wears.chest, 'still dressed'); await p.getByRole('button', { name: 'Best armour' }).click(); await p.getByRole('button', { name: 'Elytra' }).click(); await p.waitForTimeout(900); await shot('chest')
    const w = (await p.evaluate(() => window.nexus.settings())).buddy.wears; assert.ok(w.chest); assert.equal(w.back, 'elytra')
  })
  await step('goes out on the desktop, says it is done, and comes back', async () => {
    await p.getByRole('button', { name: /^Menu and settings$/ }).click(); await p.getByRole('navigation', { name: 'NEXUS' }).getByRole('button', { name: 'Workspace', exact: true }).click(); await box().fill('SLOW please'); await box().press('Enter'); await p.getByText('first part').waitFor()
    await app.evaluate(({ BrowserWindow }) => { const w = globalThis.other = new BrowserWindow({ x: 260, y: 320, width: 1100, height: 620, show: false, title: 'Another program' }); w.setAlwaysOnTop(true); w.showInactive() }); await away(true); const d = await page('desk.html'); watch(d); await until(() => up('desk.html'), 'the desktop buddy did not come'); const feet = () => d.locator('[aria-label=Buddy]').evaluate(e => Math.round(e.getBoundingClientRect().bottom))
    // It stands on the window that works. Only Windows tells where the windows are.
    if (process.platform === 'win32') { let y = 0, still = 0; await until(async () => { const v = await feet(); still = v === y ? still + 1 : 0; y = v; return still > 4 && Math.abs(v - 320) < 30 }, 'not on the window').catch(e => { throw new Error(`${e.message}: ${y}`) }) } else await d.waitForTimeout(3500)
    await d.locator('[aria-label=Buddy]').click({ force: true }); await d.getByText('Right now').waitFor(); await d.getByText('Writes the answer, for').waitFor(); await d.waitForTimeout(400); await shot('desk-work', d); await d.getByRole('button', { name: 'Close' }).click(); assert.equal(await p.locator('[aria-label=Buddy]').count(), 0)
    await p.getByRole('button', { name: 'Stop' }).click(); await p.getByText('Stopped', { exact: true }).waitFor(); await box().fill('hello there'); await box().press('Enter'); await d.getByText('I am done!').waitFor(); await d.waitForTimeout(2500); await shot('desk-done', d); await d.getByText('I am done!').click(); await d.getByText('I am done!').waitFor({ state: 'detached' })
    await app.evaluate(() => globalThis.other.destroy()); await away(false); await until(async () => !await up('desk.html'), 'the desktop buddy stayed')
  })
  await step('asks for a yes from the desktop', async () => {
    await p.evaluate(async () => window.nexus.saveSettings({ access: true })); await box().fill('DO IT'); await box().press('Enter'); await p.getByRole('alertdialog').waitFor(); await away(true); const d = await page('desk.html'); await until(() => up('desk.html'), 'not there'); await d.getByRole('alertdialog').waitFor(); await d.waitForTimeout(2000); await shot('desk-ask', d)
    for (const words of ['node --version', 'npm --version']) { await d.getByText(words).waitFor(); await d.waitForTimeout(800); await d.getByRole('button', { name: 'Allow', exact: true }).click() }
    // A file is written only after reading what goes in it: NEXUS shows that, the small card does not.
    await d.getByText('Too long to show here').waitFor(); assert.equal(await d.getByRole('button', { name: 'Allow', exact: true }).count(), 0); const a = (await p.evaluate(() => window.nexus.asks()))[0]; await assert.rejects(d.evaluate(id => window.small.answer(id, true), a.id), /refused/); await d.getByRole('button', { name: 'Refuse' }).click(); await away(false)
  })
  await step('answers from the quick bar', async () => {
    await app.evaluate(({ app }) => { app.emit('nexus-quick') }); const q = await page('quick.html'); watch(q); await until(() => up('quick.html'), 'no quick bar'); await q.getByRole('textbox').fill('What is a black hole?'); await shot('quick-empty', q); await q.getByRole('textbox').press('Enter'); await q.locator('.md').first().waitFor(); await until(async () => !(await q.getByRole('button', { name: 'Stop' }).count()), 'never ends'); await q.waitForTimeout(500); await shot('quick', q)
    await assert.rejects(q.evaluate(() => window.small.messages('someone-else')), /refused/); assert.equal(await q.evaluate(() => typeof window.nexus.saveSettings), 'undefined'); await q.keyboard.press('Escape'); await until(async () => !await up('quick.html'), 'still open')
  })
  if (existsSync(join(here, '../voice/whisper-small')) && process.env.WAV) await step('writes down what is said', async () => {
    const wav = readFileSync(process.env.WAV), sound = [...new Int16Array(wav.buffer.slice(wav.byteOffset + 46, wav.byteOffset + wav.length - (wav.length - 46) % 2))].map(v => v / 32768); await p.evaluate(() => window.nexus.saveSettings({ language: 'fr' }))
    const at = Date.now(), text = await p.evaluate(s => window.nexus.transcribe(new Float32Array(s)), sound), first = Date.now() - at, again = Date.now(); await p.evaluate(s => window.nexus.transcribe(new Float32Array(s)), sound); console.log(`     "${text}" ${first} ms, then ${Date.now() - again} ms for ${(sound.length / 16000).toFixed(1)} s`); assert.match(text, /bouton rouge/i); assert.equal(await p.evaluate(() => window.nexus.transcribe(new Float32Array(16000))), '')
  })
  assert.deepEqual(errors, []); console.log('all good')
} finally { await app.close().catch(() => {}) }
