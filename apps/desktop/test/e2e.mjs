// Drives the built app like a person would, with a stand-in for Claude Code and for Ollama.
import assert from 'node:assert/strict'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'

const require = createRequire(import.meta.url)
let pw; try { pw = require('playwright') } catch { pw = createRequire('/opt/node22/lib/node_modules/')('playwright') }
const here = import.meta.dirname, dir = mkdtempSync(join(tmpdir(), 'nexus-e2e-')), shots = process.env.SHOTS; if (shots) mkdirSync(shots, { recursive: true })
// On Windows the stand-in is laid out like an npm install, which is how NEXUS finds the real one.
if (process.platform === 'win32') { const pkg = join(dir, 'node_modules/@anthropic-ai/claude-code'); mkdirSync(pkg, { recursive: true }); copyFileSync(join(here, 'fake-claude.mjs'), join(pkg, 'cli.js')); writeFileSync(join(pkg, 'package.json'), '{"type":"module"}'); writeFileSync(join(dir, 'claude.cmd'), '') }
else copyFileSync(join(here, 'fake-claude.mjs'), join(dir, 'claude'))
const server = createServer((q, r) => q.url === '/api/tags' ? r.end('{"models":[{"name":"llama3.2:3b","size":2000000000}]}') : q.url === '/api/version' ? r.end('{"version":"0.9.0"}') : r.end('{"message":{"content":"Bonjour from the local model."}}\n{"done":true}\n'))
await new Promise(r => server.listen(0, '127.0.0.1', r))
const site = createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.setHeader('content-security-policy', "default-src 'self'; frame-ancestors 'none'"); r.setHeader('set-cookie', 'link=me; Path=/; HttpOnly; SameSite=Lax; Max-Age=9999'); r.end(`<!doctype html><title>Link</title><h1>${q.url.startsWith('/projet?') ? 'Pixel office' : 'My Link projects'}</h1><p>${q.headers.cookie ? 'signed in' : 'signed out'}</p><a href="/projet?id=abc-1">Open it</a> <a href="https://example.com/">Elsewhere</a>`) }); await new Promise(r => site.listen(0, '127.0.0.1', r)); const link = `http://127.0.0.1:${site.address().port}`
const env = { ...process.env, PATH: dir + delimiter + process.env.PATH, FAKE_DELAY: '15', NEXUS_STAY: '1', NEXUS_LINK: link, CLAUDE_CONFIG_DIR: join(dir, 'claude-home'), FAKE_LOG: join(dir, 'log'), LANG: 'en_US.UTF-8' }; delete env.ELECTRON_RUN_AS_NODE; if (process.platform === 'win32') for (const k of Object.keys(env)) if (k !== 'PATH' && k.toUpperCase() === 'PATH') delete env[k]
const launch = () => pw._electron.launch({ executablePath: require('electron'), args: [join(here, '..'), '--no-sandbox', '--host-resolver-rules=MAP shop.test 127.0.0.1', ...(process.env.SCALE ? [`--force-device-scale-factor=${process.env.SCALE}`] : []), '--lang=en-US', ...(process.platform === 'win32' ? [] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']), `--user-data-dir=${join(dir, 'data')}`], env })
let app = await launch(), p = await app.firstWindow(); const errors = []
const watch = () => { p.setDefaultTimeout(process.env.CI ? 45000 : 8000); p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()) }) }; watch()
const shot = async n => { if (shots) await p.screenshot({ path: join(shots, `${n}.png`) }) }
const go = async n => { await p.getByRole('button', { name: /^Menu (and settings|et réglages)$/ }).click(); await p.getByRole('navigation', { name: 'NEXUS' }).getByRole('button', { name: n, exact: true }).click(); await p.getByRole('navigation', { name: 'NEXUS' }).waitFor({ state: 'detached' }) }
const pick = async (list, name) => { await p.getByRole('combobox', { name: list, exact: true }).click(); await p.getByRole('option', { name }).click() }
const model = async name => { await p.getByRole('button', { name: /^Model: / }).click(); await p.getByRole('group', { name: 'Model' }).getByRole('button', { name }).click() }
const step = async (name, f) => { try { await f(); console.log('ok  ', name) } catch (e) { await shot('failure').catch(() => {}); console.error('FAIL', name); throw e } }
const box = () => p.getByRole('textbox', { name: 'Write a message' })
try {
  await step('opens on an empty workspace, both AIs found', async () => {
    await p.getByText('What are we working on?').waitFor(); await p.evaluate(u => window.nexus.saveSettings({ ollamaUrl: u }), `http://127.0.0.1:${server.address().port}`)
    const claude = (await p.evaluate(() => window.nexus.status())).find(s => s.id === 'claude-code'); assert.match(claude.version ?? '', /9\.9\.9/, 'the stand-in must answer, never the real Claude Code')
    await p.reload(); await go('Claude'); await p.getByText('Connected').nth(1).waitFor(); await shot('claude'); await go('Workspace'); await p.waitForTimeout(1500); await shot('empty')
  })
  await step('Prompt OP rewrites, shows the original and gives it back', async () => {
    await p.evaluate(async () => window.nexus.saveSettings({ promptOp: { ...(await window.nexus.settings()).promptOp, engine: 'templates' } })); await p.reload()
    const src = 'Hello! Could you please write a TypeScript function that finds the newest file in a folder? It must not use any library. It must not use any library. I am building a backup tool. Answer as a list.'
    await box().fill(src); await p.getByRole('button', { name: 'Prompt OP' }).click(); await p.getByText('Prompt improved').waitFor()
    const v = await box().inputValue(); assert.match(v, /## Goal\nWrite a TypeScript function/); assert.equal(v.match(/must not use/g).length, 1); await shot('prompt-op')
    await p.getByRole('button', { name: 'See original' }).click(); await p.locator('p', { hasText: 'Could you please' }).waitFor()
    await p.getByRole('button', { name: 'Restore original' }).click(); assert.equal(await box().inputValue(), src); await p.getByRole('button', { name: 'Prompt OP' }).click(); await p.getByText('Prompt improved').waitFor()
  })
  await step('sends, streams, shows code and plan usage', async () => {
    await p.getByRole('button', { name: 'Send' }).click(); await p.getByRole('button', { name: 'Answer again' }).waitFor()
    assert.equal(await p.locator('article').count(), 1); await p.locator('pre code').getByText('newest').first().waitFor(); await p.getByText('42 %').waitFor(); await shot('answer')
  })
  await step('answers again in place, with a chosen model', async () => {
    await model(/^llama3.2:3b/); await p.getByRole('button', { name: 'Answer again' }).click(); await p.getByText('Bonjour from the local model.').waitFor(); assert.equal(await p.locator('article').count(), 1)
  })
  await step('explains a failure and keeps the question', async () => {
    await model(/^Claude Opus 5\.6/); await box().fill('FAIL now'); await box().press('Enter'); await p.getByText('Claude Code is signed out').waitFor(); await p.getByText('FAIL now').waitFor()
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
  await step('shows where Claude works, what it used and what it made', async () => {
    const side = () => p.getByRole('complementary', { name: 'Behind the work' })
    await go('Claude'); await p.locator('label', { hasText: 'Use my skills' }).click(); await p.locator('label', { hasText: 'Use my connectors' }).click(); await p.waitForTimeout(200)
    const work = join(shots ? tmpdir() : dir, 'star-map'); mkdirSync(work, { recursive: true }); await app.evaluate(({ dialog }, f) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] }) }, work)
    await go('Projects'); await p.getByRole('button', { name: 'Choose a folder' }).click(); await p.locator('label', { hasText: 'create and change files' }).click(); await p.waitForTimeout(200); await p.getByRole('button', { name: 'Start a conversation' }).click()
    await box().fill('Make me a star map page'); await box().press('Enter'); await side().getByText('Star map.html').waitFor(); await side().getByText('site.html').waitFor(); await side().getByText('Claude Code 9.9.9').waitFor(); await side().getByText('docs', { exact: true }).first().waitFor()
    await side().locator('label', { hasText: 'plugin:emerald:coffre' }).click(); await p.waitForTimeout(200); assert.deepEqual((await p.evaluate(() => window.nexus.settings())).claude.allowed, ['plugin:emerald:coffre']); await shot('panel')
    await app.evaluate(({ shell }) => { shell.openPath = async f => { globalThis.opened = f; return '' } }); await side().getByRole('button', { name: 'Open site.html' }).click(); await p.waitForTimeout(200); assert.equal(await app.evaluate(() => globalThis.opened), join(work, 'site.html'))
    await assert.rejects(p.evaluate(() => window.nexus.openFile('../x', 0)))
    await side().getByRole('button', { name: 'Hide the right panel' }).click(); await side().waitFor({ state: 'detached' }); await p.getByRole('button', { name: 'Show the right panel' }).click(); await side().waitFor()
  })
  await step('stays readable on a wallpaper', async () => {
    const wall = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 1600; c.height = 900; const g = c.getContext('2d'); for (let i = 0; i < 400; i++) { g.fillStyle = `hsl(${i * 37 % 360} 80% ${45 + i % 5 * 11}%)`; g.fillRect(i * 131 % 1600, i * 71 % 900, 190, 120) } return c.toDataURL('image/webp') })
    const before = await p.evaluate(() => window.nexus.settings()); await p.evaluate(([t, w]) => window.nexus.saveSettings({ theme: { ...t, wallpaper: w } }), [before.theme, wall]); await p.reload(); await p.getByRole('button', { name: /^Make me a star/ }).first().click(); await p.locator('article').waitFor(); await p.waitForTimeout(500); await shot('wallpaper')
    await go('Settings'); await p.waitForTimeout(300); await shot('wallpaper-settings'); await go('Workspace'); await p.getByRole('button', { name: 'New conversation' }).click(); await p.waitForTimeout(700); await shot('wallpaper-empty'); await p.evaluate(t => window.nexus.saveSettings({ theme: t }), before.theme); await p.reload(); await p.getByText('What are we working on?').waitFor()
  })
  await step('offers an update and follows it', async () => {
    const tell = update => app.evaluate(({ BrowserWindow }, update) => BrowserWindow.getAllWindows()[0].webContents.send('nexus:event', { type: 'update', update }), { version: '9.0.0', percent: 0, detail: '', ...update })
    await tell({ state: 'available' }); const d = p.getByRole('dialog'); await d.getByText('9.0.0').waitFor(); await shot('update'); await d.getByRole('button', { name: 'Update now' }).click(); await tell({ state: 'downloading', percent: 40 }); await d.getByText('40 %').waitFor(); await tell({ state: 'error', detail: 'no network' }); await d.getByText('no network').waitFor(); await d.getByRole('button', { name: 'Later' }).click(); assert.equal(await d.count(), 0)
  })
  await step('blocks a model everywhere', async () => {
    await go('Settings'); await p.getByRole('tab', { name: 'Models and router' }).click(); await p.waitForTimeout(200); await shot('models'); await p.getByRole('row', { name: /Claude Opus/ }).locator('label').click(); await go('Workspace')
    await p.getByRole('button', { name: /^Model: / }).click(); const menu = p.getByRole('group', { name: 'Model' }); await menu.getByRole('button', { name: /Sonnet 5\.6/ }).waitFor(); assert.equal(await menu.getByRole('button', { name: /Opus 5\.6/ }).count(), 0); await menu.getByRole('button', { name: /Opus 5\.5/ }).waitFor(); await p.keyboard.press('Escape')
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
  await step('commands, colour wheel, questions and search', async () => {
    await go('Workspace'); await p.getByRole('button', { name: 'New conversation' }).click(); await p.evaluate(async () => window.nexus.saveSettings({ promptOp: { ...(await window.nexus.settings()).promptOp, engine: 'claude' } })); await p.reload()
    await box().pressSequentially('a button /col'); await p.getByRole('option', { name: /^\/color/ }).waitFor(); await p.keyboard.press('Enter'); await p.getByLabel('Colour code').fill('#a34dff'); await p.getByRole('button', { name: 'Insert #A34DFF' }).click(); assert.equal(await box().inputValue(), 'a button #A34DFF ')
    const locked = p.getByRole('button', { name: 'Prompt OP' }).evaluate(b => new Promise(done => { const box = document.querySelector('textarea'), before = box.value; new MutationObserver((_, o) => { o.disconnect(); done(box.readOnly && box.value === before) }).observe(box, { attributes: true, attributeFilter: ['readonly'] }); setTimeout(() => done('never locked'), 5000); b.click() })); assert.equal(await locked, true, 'nothing typed while it is rewritten may be lost'); await p.waitForFunction(() => /Better: a button #A34DFF/.test(document.querySelector('textarea').value)); await box().fill('/copy this file'); await p.keyboard.press('Enter'); await p.locator('.sent', { hasText: '/copy this file' }).waitFor(); await p.getByRole('button', { name: 'Stop', exact: true }).waitFor({ state: 'detached' }); await p.getByRole('button', { name: 'New conversation' }).click()
    await box().fill('/concise '); await p.getByRole('option', { name: /^Brief/ }).click(); assert.equal(await p.evaluate(async () => (await window.nexus.settings()).concise), 'on')
    await box().fill('ASK me'); await p.keyboard.press('Enter'); await p.getByRole('button', { name: 'Wild' }).click(); await shot('questions'); await p.getByRole('button', { name: 'Answer', exact: true }).click(); await p.getByText('→ Wild').waitFor()
    await p.getByRole('button', { name: 'Star map colours' }).first().waitFor(); await p.getByRole('button', { name: 'Stop', exact: true }).waitFor({ state: 'detached' })
    const set = () => p.evaluate(async () => { const s = await window.nexus.settings(); return [s.web, s.effort, s.concise] }), was = await set()
    await box().fill(''); await box().pressSequentially('Look at /'); await p.getByRole('option', { name: /^\/web/ }).waitFor(); assert.equal(await p.getByRole('option', { name: /^\/compact/ }).count(), 0); await p.keyboard.type('web'); await p.keyboard.press('Enter'); await p.getByRole('option', { name: 'Off', exact: true }).waitFor(); await shot('slash-inside'); await p.getByRole('option', { name: 'Off', exact: true }).click(); assert.equal(await box().inputValue(), 'Look at '); await p.waitForTimeout(150)
    await p.keyboard.type('this, /effort hi'); await p.keyboard.press('Enter'); await p.waitForTimeout(150); await p.keyboard.type('then '); assert.equal(await box().inputValue(), 'Look at this, then '); await p.waitForTimeout(200); assert.deepEqual((await set()).slice(0, 2), [false, 'high'])
    await box().fill('/web on /effort auto /concise off hello you'); await p.keyboard.press('Enter'); await p.locator('.sent', { hasText: /^hello you/ }).waitFor(); assert.deepEqual(await set(), [true, 'auto', 'off']); await p.getByRole('button', { name: 'Stop', exact: true }).waitFor({ state: 'detached' }); await p.getByRole('button', { name: 'New conversation' }).click()
    await p.evaluate(([web, effort, concise]) => window.nexus.saveSettings({ web, effort, concise }), was)
    await box().fill('/context'); await p.keyboard.press('Enter'); await p.getByText('native /context').waitFor()
    await p.keyboard.press('Control+k'); await p.keyboard.type('star map'); await p.getByRole('option', { name: /Star map colours/ }).waitFor(); await p.keyboard.press('Escape'); await p.getByRole('dialog').waitFor({ state: 'detached' }); assert.equal(await box().evaluate(e => e === document.activeElement), true, 'the search gives the keyboard back')
  })
  await step('picks a version and an effort', async () => {
    const button = () => p.getByRole('button', { name: /^Model: / }), menu = p.getByRole('group', { name: 'Model' }); await p.getByRole('button', { name: 'New conversation' }).click(); await button().click()
    await menu.getByRole('button', { name: 'Claude Sonnet: older version' }).click(); await menu.getByRole('button', { name: 'Claude Sonnet 5.5' }).waitFor(); await menu.getByRole('radio', { name: 'Very high' }).click(); await p.waitForTimeout(200); await shot('models-menu'); assert.equal(await button().getAttribute('aria-label'), 'Model: Claude Sonnet 5.5, Very high')
    await menu.getByRole('button', { name: 'Claude Sonnet 5.5' }).focus(); await p.keyboard.press('ArrowRight'); await menu.getByRole('button', { name: 'Claude Sonnet 5.6' }).waitFor(); await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowLeft'); await menu.getByRole('button', { name: 'Claude Sonnet 5', exact: true }).waitFor(); await p.keyboard.press('Escape'); await menu.waitFor({ state: 'detached' })
    await box().fill('hello'); await p.keyboard.press('Enter'); await p.getByRole('button', { name: 'Answer again' }).waitFor(); const { args } = JSON.parse(readFileSync(join(dir, 'log'), 'utf8').trim().split('\n').at(-1)); assert.equal(args[args.indexOf('--model') + 1], 'claude-sonnet-5'); assert.equal(args[args.indexOf('--effort') + 1], 'xhigh'); await p.evaluate(() => window.nexus.saveSettings({ effort: 'auto' }))
  })
  await step('gives unrelated tasks their own conversation', async () => {
    await p.getByRole('button', { name: 'New conversation' }).click(); await box().fill('SPLIT these'); await p.keyboard.press('Enter'); const card = p.getByRole('group', { name: /own conversation/ }); await card.getByText('Opened in their own conversation').waitFor(); assert.equal(await p.getByText('```split').count(), 0); await p.waitForTimeout(300); await shot('split')
    await card.getByRole('button', { name: 'Open' }).first().click(); await p.locator('.sent', { hasText: 'Give me a pancake recipe' }).waitFor()
  })
  await step('shows what Claude did, edits, copies and forgets', async () => {
    await p.getByRole('button', { name: 'New conversation' }).click(); await box().fill('THINK about it'); await p.keyboard.press('Enter'); await p.getByText('Thought about it, 1 action').click(); await p.getByText('I compare the two options first.').waitFor(); await p.getByText('Searches the web: weather in Lyon').waitFor(); await shot('thinking')
    await p.locator('.sent').hover(); await p.getByRole('button', { name: 'Edit the message' }).click(); await p.getByRole('textbox', { name: 'Edit the message' }).fill('THINK better'); await p.getByText('The answers after it will be replaced.').waitFor(); await shot('edit'); await p.keyboard.press('Enter'); await p.locator('.sent', { hasText: 'THINK better' }).waitFor(); await p.getByRole('button', { name: 'Answer again' }).waitFor(); assert.equal(await p.locator('article').count(), 1)
    const count = async () => (await p.evaluate(() => window.nexus.conversations())).length, before = await count(); await p.getByRole('button', { name: 'Continue in a copy from here' }).click(); await p.locator('header', { hasText: '(copy)' }).waitFor(); assert.equal(await count(), before + 1)
    await p.getByRole('button', { name: 'New conversation' }).click(); await p.getByRole('button', { name: 'Make it temporary' }).click(); await p.waitForTimeout(500); await shot('temporary'); await box().fill('hidden words'); await p.keyboard.press('Enter'); await p.getByRole('button', { name: 'Answer again' }).waitFor(); assert.equal(await count(), before + 1); await p.getByRole('button', { name: 'New conversation' }).click(); await p.waitForTimeout(200); assert.deepEqual(await p.evaluate(() => window.nexus.searchConversations('hidden words')), [])
  })
  await step('gives Claude a browser, and asks for each site and each action', async () => {
    const shop = createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end(`<!doctype html><title>Shop</title><body style="font:20px sans-serif"><h1>Tea shop</h1><label>Name <input name=who></label><label>Secret <input type=password></label><select aria-label=Size><option>Small<option>Large</select><button onclick="document.querySelector('p').textContent='Hello '+document.querySelector('input').value+', '+document.querySelector('select').value">Greet</button><button onclick="alert('Careful');console.error('it broke')">Break</button><a href="http://127.0.0.1:${shop.address().port}/other">Away</a><p>nothing yet</p>`) }); await new Promise(r => shop.listen(0, '127.0.0.1', r)); const port = shop.address().port, card = p.getByRole('alertdialog')
    const browse = async (...calls) => { await p.getByRole('button', { name: 'New conversation' }).click(); await box().fill(`BROWSE\n${calls.map(([n, i = {}]) => `${n} ${JSON.stringify(i)}`).join('\n')}`); await p.getByRole('button', { name: 'Send' }).click() }, done = async () => { await p.getByRole('button', { name: 'Answer again' }).waitFor(); return p.locator('article').last().locator('pre code').innerText() }
    const allow = async (words, how = 'Allow') => { await card.getByText(words).waitFor(); await card.getByRole('button', { name: how, exact: true }).click() }
    await browse(['browser_open', { url: `http://shop.test:${port}/` }], ['browser_read'], ['browser_act', { action: 'type', ref: 'Name', text: 'Zoé' }], ['browser_act', { action: 'choose', ref: 'Size', text: 'Large' }], ['browser_act', { action: 'click', ref: 'Greet' }], ['browser_act', { action: 'type', ref: 'Secret', text: 'x' }], ['browser_act', { action: 'click', ref: 'Break' }], ['browser_read'], ['browser_picture', { width: 390 }], ['browser_act', { action: 'click', ref: 'Away' }], ['browser_read'])
    await card.getByText('Claude wants to open a web page').waitFor(); await allow(`http://shop.test:${port}/`); await card.getByText('“Name”: Zoé').waitFor(); await p.waitForTimeout(400); await shot('browser-ask'); await allow('“Name”: Zoé'); await card.getByText('“Size”: Large').waitFor(); await allow('“Size”: Large', 'Allow every action here'); await allow(`http://127.0.0.1:${port}/other`, 'Refuse')
    const said = await done(); for (const w of ['nothing yet', 'Hello Zoé, Large', 'ERROR Passwords, codes and cards', 'a alert: “Careful”', 'it broke', 'image/jpeg full', 'ERROR The person said no to this page']) assert.ok(said.includes(w), `${w} is missing from:\n${said}`); await shot('browser')
    assert.equal(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter(w => w.getTitle().includes('/other')).length), 1)
    await browse(['browser_open', { url: 'nexus-page://x/' }], ['browser_read'], ['browser_open', { url: 'http://127.0.0.1:1/' }]); await allow('http://127.0.0.1:1/'); const no = await done(); for (const w of ['Only http, https and files', 'No page is open', 'It did not open: ERR_UNSAFE_PORT']) assert.ok(no.includes(w), `${w} is missing from:\n${no}`)
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter(w => w.getTitle().startsWith('http')).forEach(w => w.destroy())); errors.length = 0; shop.close()
  })
  await step('shows its steps, and goes on when a long job ends', async () => {
    await p.getByRole('button', { name: 'New conversation' }).click(); await box().fill('BUILD'); await p.keyboard.press('Enter'); await p.getByText('npm run build').waitFor(); await shot('plan'); const steps = p.getByRole('list', { name: 'Steps' }); assert.match(await steps.locator('[aria-current=step]').innerText(), /^Build\s*, in progress$/); await p.getByText('It is built.').waitFor(); await p.getByRole('button', { name: 'Answer again' }).waitFor(); assert.equal(await steps.getByText(', done').count(), 3); assert.equal(await p.getByText('npm run build').count(), 0); await shot('plan-done')
  })
  await step('asks before it acts on this PC', async () => {
    await p.getByRole('button', { name: 'New conversation' }).click(); await box().fill('DO IT'); await p.keyboard.press('Enter'); const card = p.getByRole('alertdialog'); await card.getByText('node --version').waitFor(); await p.waitForTimeout(400); await shot('access'); assert.equal(await box().evaluate(e => e === document.activeElement), true, 'a key pressed while typing must not say yes')
    await p.getByRole('button', { name: 'New conversation' }).click(); await p.getByRole('status').getByText('Claude is waiting for your yes').waitFor(); await p.waitForTimeout(400); await shot('access-elsewhere'); await p.getByRole('status').getByRole('button', { name: 'See' }).click()
    await card.getByRole('button', { name: 'Allow every command here' }).click(); await card.getByText('/elsewhere/x.txt').waitFor(); await card.getByText('See what will be written').click(); await card.getByText('hello', { exact: true }).waitFor(); await p.waitForTimeout(300); await shot('access-write'); await card.getByRole('button', { name: 'Refuse' }).click()
    await p.getByText('node: allow, npm: allow, file: deny, other: deny').waitFor(); assert.equal(await card.count(), 0)
    await p.getByRole('button', { name: 'Use this PC' }).click(); await box().fill('hello'); await p.keyboard.press('Enter'); await p.getByRole('button', { name: 'Stop', exact: true }).waitFor(); await p.getByRole('button', { name: 'Stop', exact: true }).waitFor({ state: 'detached' }); const { args } = JSON.parse(readFileSync(join(dir, 'log'), 'utf8').trim().split('\n').at(-1)); assert.ok(!args[args.indexOf('--tools') + 1].includes('Bash')); await p.getByRole('button', { name: 'Use this PC' }).click()
  })
  await step('takes a message while Claude works', async () => {
    await p.getByRole('button', { name: 'New conversation' }).click(); await box().fill('SLOW'); await p.keyboard.press('Enter'); await p.getByText('first part').waitFor()
    await box().fill('hello again'); await p.waitForTimeout(300); await shot('while-working'); await p.keyboard.press('Enter'); await p.waitForTimeout(200); assert.equal(await box().inputValue(), 'hello again'); await p.keyboard.press('Control+Enter'); await p.getByRole('list', { name: 'Waiting messages' }).getByText('hello again').waitFor(); assert.equal(await box().inputValue(), ''); await shot('waiting')
    await p.getByRole('button', { name: 'Stop', exact: true }).click(); await p.getByText('This function reads the folder once').last().waitFor(); await p.getByRole('button', { name: 'Stop', exact: true }).waitFor({ state: 'detached' }); assert.equal(await p.getByRole('list', { name: 'Waiting messages' }).count(), 0)
    await p.getByRole('button', { name: 'New conversation' }).click(); await box().fill('LISTEN'); await p.keyboard.press('Enter'); await p.getByText('Working on it.').waitFor(); await box().fill('in blue please'); await p.keyboard.press('Control+Enter'); await p.getByText('I also read: in blue please').waitFor(); assert.equal(await p.locator('article').count(), 2); await p.waitForTimeout(400); await shot('listened')
  })
  await step('shows Link inside NEXUS, closed to everything else', async () => {
    const inside = code => app.evaluate(async ({ webContents }, code) => { const g = webContents.getAllWebContents().find(w => w.getType() === 'webview'); return g ? g.executeJavaScript(code) : null }, code), until = async (code, want) => { for (let i = 0; i < 80; i++) { if (await inside(code).catch(() => null) === want) return; await p.waitForTimeout(100) } assert.equal(await inside(code), want) }
    await go('Link'); await until('document.querySelector("h1").textContent', 'My Link projects'); assert.deepEqual(await inside('[typeof nexus, typeof require, typeof process]'), ['undefined', 'undefined', 'undefined'])
    await inside('document.querySelector("a").click()'); await until('document.querySelector("h1").textContent', 'Pixel office'); await until('document.querySelector("p").textContent', 'signed in'); await p.getByRole('button', { name: 'Office' }).waitFor(); await p.waitForTimeout(400); await shot('link')
    await app.evaluate(({ shell }) => { shell.openExternal = async u => { globalThis.outside = u } }); await inside('document.querySelectorAll("a")[1].click()'); await p.waitForTimeout(400); assert.equal(await app.evaluate(() => globalThis.outside), 'https://example.com/'); await until('location.pathname', '/projet')
    await p.evaluate(() => { const w = document.createElement('webview'); w.src = 'https://example.com/'; w.setAttribute('partition', 'persist:link'); document.body.append(w); setTimeout(() => w.remove(), 600) }); await p.waitForTimeout(700); assert.equal(await app.evaluate(({ webContents }) => webContents.getAllWebContents().filter(w => w.getURL().includes('example.com')).length), 0)
    await go('Workspace'); await go('Link'); await until('document.querySelector("h1").textContent', 'Pixel office'); await p.getByRole('button', { name: 'My projects' }).click(); await until('location.pathname', '/projets'); await go('Workspace')
  })
  await step('previews a page in a closed frame', async () => {
    await p.getByRole('button', { name: 'New conversation' }).click(); await box().fill('MAKE a page'); await p.keyboard.press('Enter'); await p.locator('article').getByRole('button', { name: 'Preview' }).click(); const f = p.frameLocator('iframe'); await f.getByRole('heading', { name: 'Stars' }).waitFor(); await shot('preview')
    const inside = p.frames().find(x => x.url().startsWith('nexus-page:')); assert.deepEqual(await inside.evaluate(async () => [typeof window.nexus, await fetch('https://example.com').then(() => 'open', () => 'closed'), origin]), ['undefined', 'closed', 'null']); await p.getByRole('dialog').getByRole('button', { name: 'Close' }).click(); await p.locator('iframe').waitFor({ state: 'detached' })
  })
  await step('finds, installs and removes a plugin and a connector', async () => {
    const answer = n => app.evaluate(({ dialog }, n) => { dialog.showMessageBox = async (_w, o) => { globalThis.asked = o; return { response: n } } }, n)
    await go('Integrations'); await p.getByRole('button', { name: 'Install frontend-design' }).waitFor(); await shot('integrations'); await p.getByRole('searchbox').fill('browser'); await p.getByRole('button', { name: 'Install frontend-design' }).waitFor({ state: 'detached' })
    await answer(0); await p.getByRole('button', { name: 'Install playwright' }).click(); await p.waitForTimeout(400); assert.match(await app.evaluate(() => globalThis.asked.detail), /run programs on this PC/); await p.getByRole('button', { name: 'Install playwright' }).waitFor()
    await answer(1); await p.getByRole('button', { name: 'Install playwright' }).click(); await p.getByRole('button', { name: 'Install playwright' }).waitFor({ state: 'detached' }); await p.getByRole('radio', { name: 'Installed' }).click(); await p.getByRole('searchbox').fill(''); await p.getByRole('button', { name: 'Remove playwright' }).waitFor()
    await p.getByRole('radio', { name: 'Connectors' }).click(); await p.getByRole('button', { name: 'Add Notion' }).waitFor(); await shot('connectors'); await p.getByRole('button', { name: 'Add Notion' }).click(); await p.getByRole('button', { name: 'Sign in Notion' }).waitFor(); await shot('installed'); assert.ok((await p.evaluate(() => window.nexus.settings())).claude.allowed.includes('notion'))
    await p.getByRole('button', { name: 'Remove Notion' }).click(); await p.getByRole('button', { name: 'Remove Notion' }).waitFor({ state: 'detached' }); await p.getByRole('button', { name: 'Remove playwright' }).click(); await p.getByRole('button', { name: 'Remove playwright' }).waitFor({ state: 'detached' }); assert.ok(!(await p.evaluate(() => window.nexus.settings())).claude.allowed.includes('notion')); await go('Workspace')
  })
  await step('the window cannot reach Node or the web', async () => {
    assert.deepEqual(await p.evaluate(() => [typeof require, typeof process]), ['undefined', 'undefined']); await assert.rejects(p.evaluate(() => fetch('https://example.com'))); await assert.rejects(p.evaluate(() => window.nexus.saveSettings({ claudePath: 'x' })))
    errors.length = 0 // the refused request logs an error, as it should
  })
  await step('comes back by itself when its window crashes', async () => {
    const text = await app.evaluate(async ({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().find(w => w.webContents.getURL().includes('renderer') || w.webContents.getURL().startsWith('nexus')); w.webContents.forcefullyCrashRenderer(); for (let i = 0; i < 50; i++) { await new Promise(r => setTimeout(r, 200)); if (w.webContents.isCrashed() || w.webContents.isLoading()) continue; const t = await w.webContents.executeJavaScript('document.body.innerText').catch(() => ''); if (t.includes('New conversation')) return t } return '' }); assert.ok(text, 'the window stayed empty')
  })
  await step('remembers everything after a restart', async () => {
    await app.close(); const db = new DatabaseSync(join(dir, 'data', 'nexus.db')); db.exec(`update settings set value = '"0.2.1"' where key = 'seenVersion'`); db.close()
    app = await launch(); p = await app.firstWindow(); watch(); await p.getByRole('dialog').getByText('What is new in 1.0.0').waitFor(); await p.waitForTimeout(400); await shot('news'); await p.getByRole('button', { name: 'Got it' }).click(); await p.reload(); await p.waitForTimeout(700); assert.equal(await p.getByRole('dialog').count(), 0); await p.getByText('What are we working on?').waitFor(); await p.getByRole('button', { name: /^Write a TypeScript/ }).waitFor()
    assert.equal(await p.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(242, 242, 242)'); await go('Settings'); await p.getByRole('tab', { name: 'Studio' }).click(); await p.getByRole('button', { name: 'Nexus', exact: true }).click(); await p.getByRole('tab', { name: 'General' }).click(); await p.getByRole('radio', { name: 'Français' }).click(); await p.getByText('Réglages').first().waitFor()
  })
  await step('fits a small window', async () => {
    await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; w.unmaximize(); w.setSize(480, 760) }); await go('Espace de travail'); await p.waitForTimeout(700); await shot('small'); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  })
  assert.deepEqual(errors, [])
  console.log('all good')
} finally { await app.close().catch(() => {}); server.close(); site.closeAllConnections(); site.close() }
