// Drives the built app like a person would, with a stand-in for Claude Code and for Ollama.
import assert from 'node:assert/strict'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'

const require = createRequire(import.meta.url)
let pw; try { pw = require('playwright') } catch { pw = createRequire('/opt/node22/lib/node_modules/')('playwright') }
const here = import.meta.dirname, dir = mkdtempSync(join(tmpdir(), 'nexus-e2e-')), shots = process.env.SHOTS; if (shots) mkdirSync(shots, { recursive: true })
copyFileSync(join(here, 'fake-claude.mjs'), join(dir, 'claude'))
const server = createServer((q, r) => q.url === '/api/tags' ? r.end('{"models":[{"name":"llama3.2:3b","size":2000000000}]}') : q.url === '/api/version' ? r.end('{"version":"0.9.0"}') : r.end('{"message":{"content":"Bonjour from the local model."}}\n{"done":true}\n'))
await new Promise(r => server.listen(0, '127.0.0.1', r))
const env = { ...process.env, PATH: dir + delimiter + process.env.PATH, FAKE_DELAY: '15', FAKE_LOG: join(dir, 'log'), LANG: 'en_US.UTF-8' }; delete env.ELECTRON_RUN_AS_NODE
const launch = () => pw._electron.launch({ executablePath: require('electron'), args: [join(here, '..'), '--no-sandbox', ...(process.env.SCALE ? [`--force-device-scale-factor=${process.env.SCALE}`] : []), '--lang=en-US', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', `--user-data-dir=${join(dir, 'data')}`], env })
let app = await launch(), p = await app.firstWindow(); const errors = []
const watch = () => { p.setDefaultTimeout(process.env.CI ? 45000 : 8000); p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()) }) }; watch()
const shot = async n => { if (shots) await p.screenshot({ path: join(shots, `${n}.png`) }) }
const go = n => p.getByRole('navigation').getByRole('button', { name: n, exact: true }).click()
const step = async (name, f) => { try { await f(); console.log('ok  ', name) } catch (e) { await shot('failure'); console.error('FAIL', name); throw e } }
const box = () => p.getByRole('textbox', { name: 'Write a message' })
try {
  await step('opens on an empty workspace, both AIs found', async () => {
    await p.getByText('What are we working on?').waitFor(); await p.evaluate(u => window.nexus.saveSettings({ ollamaUrl: u }), `http://127.0.0.1:${server.address().port}`)
    await p.reload(); await go('Integrations'); await p.getByText('Connected').nth(1).waitFor(); await shot('integrations'); await go('Workspace'); await p.waitForTimeout(1500); await shot('empty')
  })
  await step('Prompt OP rewrites, shows the original and gives it back', async () => {
    const src = 'Hello! Could you please write a TypeScript function that finds the newest file in a folder? It must not use any library. It must not use any library. I am building a backup tool. Answer as a list.'
    await box().fill(src); await p.getByRole('button', { name: 'Prompt OP' }).click(); await p.getByText('Prompt improved').waitFor()
    const v = await box().inputValue(); assert.match(v, /## Goal\nWrite a TypeScript function/); assert.equal(v.match(/must not use/g).length, 1); await shot('prompt-op')
    await p.getByRole('button', { name: 'See original' }).click(); await p.locator('p', { hasText: 'Could you please' }).waitFor()
    await p.getByRole('button', { name: 'Restore original' }).click(); assert.equal(await box().inputValue(), src); await p.getByRole('button', { name: 'Prompt OP' }).click(); await p.getByText('Prompt improved').waitFor()
  })
  await step('sends, streams, shows code and plan usage', async () => {
    await p.getByRole('button', { name: 'Send' }).click(); await p.getByRole('button', { name: 'Stop' }).waitFor(); await p.getByRole('button', { name: 'Answer again' }).waitFor()
    assert.equal(await p.locator('article').count(), 1); await p.locator('pre code').getByText('newest').first().waitFor(); await p.getByText('42 %').waitFor(); await shot('answer')
  })
  await step('answers again in place, with a chosen model', async () => {
    await p.getByRole('combobox', { name: 'Model' }).selectOption({ label: 'llama3.2:3b' }); await p.getByRole('button', { name: 'Answer again' }).click(); await p.getByText('Bonjour from the local model.').waitFor(); assert.equal(await p.locator('article').count(), 1)
  })
  await step('explains a failure and keeps the question', async () => {
    await p.getByRole('combobox', { name: 'Model' }).selectOption({ label: 'Claude Opus' }); await box().fill('FAIL now'); await box().press('Enter'); await p.getByText('Claude Code is signed out').waitFor(); await p.getByText('FAIL now').waitFor()
  })
  await step('stops an answer and keeps its beginning', async () => {
    await box().fill('SLOW please'); await box().press('Enter'); await p.getByText('first part').waitFor(); await p.getByRole('button', { name: 'Stop' }).click(); await p.getByText('Stopped', { exact: true }).waitFor()
  })
  await step('attaches a file and refuses one it cannot read', async () => {
    const f = p.locator('input[type=file]'); await f.setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') }); await p.getByText('notes.txt').waitFor()
    await f.setInputFiles({ name: 'x.bin', mimeType: 'application/octet-stream', buffer: Buffer.from([0, 255, 254]) }); await p.getByText('This file is not text or a picture').waitFor(); await p.getByRole('button', { name: 'Close' }).click(); await p.getByRole('button', { name: 'Remove notes.txt' }).click()
  })
  await step('creates a project and a profile', async () => {
    await go('Projects'); await p.getByRole('button', { name: 'New project' }).click(); await p.getByRole('textbox', { name: 'Name' }).fill('Backup tool'); await p.getByRole('button', { name: 'Save' }).click(); await shot('projects')
    await go('Agents'); await p.getByRole('button', { name: 'New profile' }).click(); await p.getByRole('radio', { name: 'Thorough' }).click(); await p.getByRole('button', { name: 'Save' }).click(); await p.getByRole('button', { name: 'Use', exact: true }).click(); await p.waitForTimeout(200); await shot('agents')
  })
  await step('blocks a model everywhere', async () => {
    await go('Settings'); await p.getByRole('tab', { name: 'Models and router' }).click(); await p.waitForTimeout(200); await shot('models'); await p.getByRole('row', { name: /Claude Opus/ }).locator('label').click(); await go('Workspace')
    assert.ok(!(await p.getByRole('combobox', { name: 'Model' }).innerText()).includes('Opus'))
  })
  await step('changes and saves a theme', async () => {
    await go('Settings'); await p.getByRole('tab', { name: 'Studio' }).click(); await shot('studio'); await p.getByRole('button', { name: 'Daylight', exact: true }).click(); await p.waitForTimeout(300); await shot('studio-light')
    assert.equal(await p.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(242, 242, 242)'); await go('Workspace'); await p.getByRole('button', { name: 'New conversation' }).click(); await p.waitForTimeout(900); await shot('empty-light')
  })
  await step('shows the plan, and mixes a readable theme', async () => {
    await p.getByRole('button', { name: 'You, Max' }).click(); await p.getByRole('tab', { name: 'Studio' }).click(); await p.getByRole('button', { name: 'Surprise me' }).click(); await p.waitForTimeout(300); await shot('mix'); assert.equal(await p.getByText('may be hard to read').count(), 0)
    await p.getByRole('button', { name: 'Second colour #4C9DFF' }).click(); await p.waitForTimeout(150); assert.equal(await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--secondary')), '#4C9DFF')
    for (const n of ['Nebula', 'Deep field']) { await p.getByRole('button', { name: n, exact: true }).click(); await go('Workspace'); await p.getByRole('button', { name: /^Write a TypeScript/ }).first().click(); await p.waitForTimeout(700); await shot(n); await go('Settings'); await p.getByRole('tab', { name: 'Studio' }).click() } await p.getByRole('button', { name: 'Daylight', exact: true }).click()
  })
  await step('the buddy acts, wears a skin file and can be switched off', async () => {
    await p.getByRole('tab', { name: 'Buddy' }).click(); const act = () => p.locator('[data-act]').getAttribute('data-act'); for (let i = 0; i < 60 && await act() === 'fall'; i++) await p.waitForTimeout(100)
    await p.getByRole('button', { name: 'Write', exact: true }).click(); await p.waitForFunction(() => document.querySelector('[data-act]').dataset.act === 'write'); await p.waitForTimeout(600); await shot('buddy')
    const png = Buffer.from(await p.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#3a6'; g.fillRect(0, 0, 64, 64); return c.toDataURL().split(',')[1] }), 'base64')
    await p.locator('input[type=file]').setInputFiles({ name: 's.png', mimeType: 'image/png', buffer: png }); await p.getByRole('button', { name: 'Back to the NEXUS suit' }).click()
    await p.locator('input[type=file]').setInputFiles({ name: 's.png', mimeType: 'image/png', buffer: Buffer.from('no') }); await p.getByText('not a Minecraft skin').waitFor(); await p.getByRole('button', { name: 'Close' }).click()
    await p.locator('label', { hasText: 'Show my buddy' }).click(); assert.equal(await p.locator('[data-act]').count(), 0); await p.locator('label', { hasText: 'Show my buddy' }).click(); await p.locator('[data-act]').waitFor({ state: 'attached' })
  })
  await step('names what is not built yet', async () => { await go('Emerald'); await p.getByText('This part is not built yet').waitFor() })
  await step('the window cannot reach Node or the web', async () => {
    assert.deepEqual(await p.evaluate(() => [typeof require, typeof process]), ['undefined', 'undefined']); await assert.rejects(p.evaluate(() => fetch('https://example.com'))); await assert.rejects(p.evaluate(() => window.nexus.saveSettings({ claudePath: 'x' })))
    errors.length = 0 // the refused request logs an error, as it should
  })
  await step('remembers everything after a restart', async () => {
    await app.close(); app = await launch(); p = await app.firstWindow(); watch(); await p.getByText('What are we working on?').waitFor(); await p.getByRole('button', { name: /^Write a TypeScript/ }).waitFor()
    assert.equal(await p.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(242, 242, 242)'); await go('Settings'); await p.getByRole('tab', { name: 'Studio' }).click(); await p.getByRole('button', { name: 'Nexus', exact: true }).click(); await p.getByRole('tab', { name: 'General' }).click(); await p.getByRole('radio', { name: 'Français' }).click(); await p.getByText('Réglages').first().waitFor()
  })
  await step('fits a small window', async () => {
    await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; w.unmaximize(); w.setSize(480, 760) }); await p.getByRole('navigation').getByRole('button').first().click(); await p.waitForTimeout(700); await shot('small'); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  })
  assert.deepEqual(errors, []); assert.ok(!readFileSync(join(dir, 'log'), 'utf8').includes('"Bash'))
  console.log('all good')
} finally { await app.close().catch(() => {}); server.close() }
