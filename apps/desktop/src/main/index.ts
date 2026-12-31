import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { basename, extname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { app, BrowserWindow, dialog, ipcMain, Menu, protocol, session, shell, type OpenDialogOptions } from 'electron'
import updater from 'electron-updater'
import { parseTheme } from '@nexus/core'
import { METHODS, type ChatEvent, type NexusApi, type Settings } from '../shared/api.ts'
import { changesSince } from '../shared/changes.ts'
import { LINK } from '../shared/link.ts'
import { kindOf } from '../shared/made.ts'
import { Browser } from './browser.ts'
import { Chat } from './chat.ts'
import { claudeCode, connectClaude, runClaude } from './claude-code.ts'
import { importClaudeHistory } from './claude-history.ts'
import { Database } from './db.ts'
import { forgetLink, guardLink } from './link.ts'
import { prepareLook } from './look.ts'
import { ollama } from './ollama.ts'
import { connectorAddress, Plugins } from './plugins.ts'
import { checkPatch, defaults, revive } from './settings.ts'
import { fetchSkin } from './skins.ts'
import { Tools } from './tools.ts'
import { Updates } from './updates.ts'

/** "owner/name", written in by the build. Empty when the app was built without one. */
declare const __REPOSITORY__: string

const CRYSTAL = 'http://127.0.0.1:8765/index.html'

// Pages Claude makes are shown in a frame with an address of its own: no access to NEXUS, to files or to the internet.
protocol.registerSchemesAsPrivileged([{ scheme: 'nexus-page', privileges: { standard: true, secure: true } }])
/** Tests point it at a stand-in. An installed NEXUS only knows the real one. */
const link = (!app.isPackaged && process.env.NEXUS_LINK) || LINK
const PAGE_RULES = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; form-action 'none'; base-uri 'none'"
const previews = new Map<string, string>()

let win: BrowserWindow | null = null
const page = join(import.meta.dirname, '../renderer/index.html'), devUrl = app.isPackaged ? undefined : process.env.ELECTRON_RENDERER_URL
const ours = (url: string) => devUrl ? url.startsWith(devUrl) : url.split(/[?#]/)[0] === pathToFileURL(page).href

function start() {
  const folder = app.getPath('userData'), emptyFolder = join(folder, 'chat'); mkdirSync(emptyFolder, { recursive: true })
  const db = new Database(join(folder, 'nexus.db')), version = app.getVersion()
  // Versions before 0.3.0 did not write down which one they were.
  const used = db.setting('language') !== undefined || db.setting('theme') !== undefined || db.conversations().length > 0
  let from = (db.setting('seenVersion') as string | undefined) ?? (used ? '0.1.0' : version); db.saveSetting('seenVersion', from)
  const read = (): Settings => { const s = defaults(app.getLocale().startsWith('fr') ? 'fr' : 'en') as any; for (const k of Object.keys(s)) { const v = db.setting(k); if (v !== undefined) s[k] = v } return revive(s) }
  let settings = read()
  const save = (patch: Partial<Settings>) => { for (const [k, v] of Object.entries(patch)) db.saveSetting(k, v); return settings = { ...settings, ...patch } }
  const emit = (e: ChatEvent) => { win?.webContents.send('nexus:event', e); if (e.type === 'asks' && e.asks.length && !win?.isFocused()) win?.flashFrame(true) }
  const updates = new Updates(updater.autoUpdater, app.isPackaged ? __REPOSITORY__ : '', update => emit({ type: 'update', update }), () => chat.busy)
  const bar = () => { const c = settings.theme.colors; return { color: '#00000000', symbolColor: c.text, height: 44 } }
  const providers = [claudeCode({ path: () => settings.claudePath, emptyFolder, look: prepareLook(emptyFolder) }), ollama(() => settings.ollamaUrl)]
  const browser = new Browser(join(import.meta.dirname, '../../build/icon.png'), !app.isPackaged && !!process.env.NEXUS_HIDDEN), tools = new Tools()
  const chat = new Chat(db, providers, () => settings, emit, { tools, home: emptyFolder, browser: (id, permit) => browser.tools(id, permit) }), fr = () => settings.language === 'fr', plugins = new Plugins((args, time) => runClaude(settings.claudePath, emptyFolder, args, time))
  const open = async (o: OpenDialogOptions) => (await dialog.showOpenDialog(win!, o)).filePaths[0]
  const write = async (name: string, data: unknown) => { const { filePath } = await dialog.showSaveDialog(win!, { defaultPath: name, filters: [{ name: 'JSON', extensions: ['json'] }] }); if (!filePath) return false; writeFileSync(filePath, JSON.stringify(data, null, 2)); return true }
  // 0.3.0 brought glass to every surface: a look saved before gets it once.
  if (!db.setting('glass')) { db.saveSetting('glass', true); const t = settings.theme; if (db.setting('theme') !== undefined && t.panels === 'solid') { const clear = (x: typeof t) => x.panels === 'solid' ? { ...x, panels: 'glass' as const, transparency: Math.max(30, x.transparency) } : x; save({ theme: clear(t), themes: settings.themes.map(clear) }) } }
  // 0.7.0 lets Claude rewrite prompts: whoever still had the first engine moves to it once.
  if (!db.setting('opClaude')) { db.saveSetting('opClaude', true); if (settings.promptOp.engine === 'templates') save({ promptOp: { ...settings.promptOp, engine: 'claude' } }) }
  const made = (id: string, i: number) => { const f = db.message(String(id)).trace?.files[i]; if (!f || !existsSync(f)) throw new Error('file-gone'); return f }
  const MIME: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.webm': 'video/webm' }
  const sure = async (message: string, yes: string, detail = '') => (await dialog.showMessageBox(win!, { type: 'warning', message, detail, noLink: true, buttons: [fr() ? 'Annuler' : 'Cancel', yes], defaultId: 0, cancelId: 0 })).response === 1

  const api: NexusApi = {
    settings: () => settings,
    saveSettings: p => { const s = save(checkPatch(p)); if (p.theme) win?.setTitleBarOverlay?.(bar()); return s },
    async pickClaude() { const f = await open({ properties: ['openFile'], filters: process.platform === 'win32' ? [{ name: 'Claude Code', extensions: ['exe', 'cmd'] }] : [] }); return f ? save({ claudePath: f }) : settings },
    async connectClaude() { connectClaude(settings.claudePath) },
    forgetClaude: () => save({ claudePath: null }),
    status: () => Promise.all(providers.map(p => settings.integrations[p.id] ? p.status() : { id: p.id, state: 'off' as const, detail: '', version: null })),
    models: () => chat.models(),
    conversations: () => db.conversations(), searchConversations: t => db.search(String(t).slice(0, 200)), messages: id => db.messages(id),
    editConversation: (id, p) => { if (p.projectId !== undefined) db.setSession(id, null); return db.editConversation(id, p) },
    deleteConversation: id => { chat.stop(id); browser.close(id); db.deleteConversation(id) },
    categories: () => db.categories(), saveCategory: c => db.saveCategory(c), deleteCategory: id => db.deleteCategory(id),
    async pickWorkFolder() {
      const f = await open({ properties: ['openDirectory'] }); if (!f) return null
      const known = db.projects().find(p => p.folder === f); if (known) return known
      // What the AI may do there is asked in a system window, never decided by the page.
      const allowed = (await dialog.showMessageBox(win!, { type: 'question', message: fr() ? `Que peut faire l’IA dans « ${basename(f)} » ?` : `What may the AI do in “${basename(f)}”?`, detail: f, buttons: fr() ? ['Annuler', 'Lire seulement', 'Lire et modifier'] : ['Cancel', 'Read only', 'Read and write'], defaultId: 1, cancelId: 0, noLink: true })).response
      if (!allowed) return null
      const p = db.saveProject({ name: basename(f), notes: '', canRead: false }); db.setProjectFolder(p.id, f)
      return db.saveProject({ id: p.id, name: p.name, notes: '', canRead: true, canWrite: allowed === 2 })
    },
    editMessage: (id, t, m) => chat.editMessage(id, t, m), fork: id => chat.fork(id), splitOff: (id, i) => chat.splitOff(id, i),
    findPlugins: t => plugins.find(String(t)), installedPlugins: () => plugins.installed(), addOfficialPlugins: () => plugins.official(),
    // Someone else's code: asked in a system window, which a page cannot press.
    async changePlugin(id, what) {
      if (!['install', 'uninstall', 'enable', 'disable'].includes(what)) throw new Error('refused')
      const p = await plugins.named(String(id)), about = [p.description, p.link ?? p.from].filter(Boolean).join('\n\n')
      if (what === 'install' && !await sure(fr() ? `Installer « ${p.name} » dans Claude Code ?` : `Install “${p.name}” in Claude Code?`, fr() ? 'Installer' : 'Install', `${about}\n\n${fr() ? 'Un plugin vient d’une autre personne. Il peut lancer des programmes sur ce PC. NEXUS utilisera ensuite tes skills et tes hooks Claude Code.' : 'A plugin is made by someone else. It can run programs on this PC. NEXUS will then use your Claude Code skills and hooks.'}`)) return false
      if (what === 'uninstall' && !await sure(fr() ? `Désinstaller « ${p.name} » de Claude Code ?` : `Remove “${p.name}” from Claude Code?`, fr() ? 'Désinstaller' : 'Remove')) return false
      await plugins.change(p, what); return true
    },
    findConnectors: t => plugins.findConnectors(String(t)), connectors: () => plugins.connectors(),
    async addConnector(name, url) {
      const at = connectorAddress(String(url)); if (!at) throw new Error('invalid:connector')
      if (!await sure(fr() ? `Ajouter le connecteur « ${name} » à Claude ?` : `Add the connector “${name}” to Claude?`, fr() ? 'Ajouter' : 'Add', `${at}\n\n${fr() ? 'Claude pourra utiliser ce service dans tes conversations NEXUS et lui envoyer ce qu’elles demandent. Ajoute seulement un service que tu connais.' : 'Claude will be able to use this service in your NEXUS conversations and send it what they need. Add only a service you know.'}`)) return false
      await plugins.add(String(name), at); return true
    },
    async removeConnector(name) { if (!await sure(fr() ? `Retirer le connecteur « ${name} » de Claude Code ?` : `Remove the connector “${name}” from Claude Code?`, fr() ? 'Retirer' : 'Remove')) return false; await plugins.remove(String(name)); return true },
    signInConnector: name => connectClaude(settings.claudePath, String(name)),
    previewPage(html) { const id = randomUUID(); previews.set(id, String(html).slice(0, 5e6)); if (previews.size > 20) previews.delete(previews.keys().next().value!); return `nexus-page://${id}/` },
    send: r => chat.send(r), retry: (id, m) => chat.retry(id, m), stop: id => chat.stop(id), asks: () => chat.asks(), answerAsk: (id, how) => chat.answerAsk(String(id), how), linkAddress: () => link,
    previewRoute: (t, m, v, p) => chat.preview(t, m, v, p), routes: () => db.routes(), clearRoutes: () => db.clearRoutes(),
    optimizeLocally: (t, m) => chat.optimizeLocally(t, m), optimizeWithClaude: (t, m, c, p) => chat.optimizeWithClaude(t, m, c, p),
    async openCrystal() { const up = await fetch(CRYSTAL, { method: 'HEAD', signal: AbortSignal.timeout(1200) }).then(r => r.ok, () => false); await shell.openExternal(up ? `${CRYSTAL}#accueil` : 'https://discord.gg/yVfu9t4MBy') },
    projects: () => db.projects(), saveProject: p => db.saveProject(p),
    async pickProjectFolder(id) { const f = await open({ properties: ['openDirectory'] }); return f ? db.setProjectFolder(id, f) : db.project(id) },
    forgetProjectFolder: id => db.setProjectFolder(id, null), deleteProject: id => db.deleteProject(id),
    exportTheme: t => write(`${parseTheme(t).name}.nexus-theme.json`, parseTheme(t)),
    async importTheme() { const f = await open({ properties: ['openFile'], filters: [{ name: 'NEXUS', extensions: ['json'] }] }); return f ? parseTheme(JSON.parse(readFileSync(f, 'utf8'))) : null },
    exportData: () => write('nexus-data.json', { app: 'NEXUS', version: app.getVersion(), ...db.dump(), settings }),
    async eraseData() { if (!await sure(fr() ? 'Effacer toutes les conversations, tous les projets et tous les réglages de ce PC, et se déconnecter de Link ? C’est définitif.' : 'Erase every conversation, project and setting on this PC, and sign out of Link? This cannot be undone.', fr() ? 'Tout effacer' : 'Erase everything')) return false; chat.stopAll(); db.erase(); await forgetLink(); await browser.forget(); from = version; db.saveSetting('seenVersion', version); db.saveSetting('glass', true); db.saveSetting('opClaude', true); settings = read(); return true },
    async fileData(id, i) { const f = made(id, i), mime = MIME[extname(f).toLowerCase()]; return mime && statSync(f).size < 40e6 ? `data:${mime};base64,${readFileSync(f).toString('base64')}` : null },
    // Pages, pictures and videos open in their usual program. Anything that could run is only shown in its folder.
    async openFile(id, i) { const f = made(id, i); if (['site', 'image', 'video'].includes(kindOf(f)) || /\.(txt|md|pdf|csv)$/i.test(f)) { const e = await shell.openPath(f); if (e) throw new Error(e) } else shell.showItemInFolder(f) },
    showFile: (id, i) => shell.showItemInFolder(made(id, i)),
    async openPage(html) { const f = join(emptyFolder, 'preview.html'); writeFileSync(f, String(html).slice(0, 5e6)); const e = await shell.openPath(f); if (e) throw new Error(e) },
    async saveText(name, text) { const { filePath } = await dialog.showSaveDialog(win!, { defaultPath: basename(String(name)) }); if (!filePath) return false; writeFileSync(filePath, String(text)); return true },
    news: () => changesSince(from, version), newsSeen: () => { from = version; db.saveSetting('seenVersion', version) },
    fetchSkin: p => fetchSkin(String(p)), updateState: () => updates.state, checkForUpdate: () => updates.check(), installUpdate: () => updates.install(),
    about: () => ({ version: app.getVersion(), dataFolder: folder })
  }
  ipcMain.handle('nexus', async (e, method: keyof NexusApi, args: unknown[]) => {
    if (e.senderFrame !== win?.webContents.mainFrame || !ours(e.senderFrame!.url) || !METHODS.includes(method)) return { ok: false, error: 'refused' }
    try { return { ok: true, value: await (api[method] as (...a: unknown[]) => unknown)(...args) } } catch (err) { return { ok: false, error: (err as Error).message } }
  })
  app.on('before-quit', () => { chat.stopAll(); browser.closeAll(); tools.close(); db.forgetTemporary() })

  protocol.handle('nexus-page', q => { const page = previews.get(new URL(q.url).hostname); return new Response(page ?? '', { status: page === undefined ? 404 : 200, headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': PAGE_RULES } }) })
  session.defaultSession.setPermissionRequestHandler((_w, p, ok) => ok(p === 'clipboard-sanitized-write'))
  win = new BrowserWindow({ width: 1320, height: 860, minWidth: 420, minHeight: 520, show: false, backgroundColor: settings.theme.colors.bg, title: 'NEXUS', titleBarStyle: 'hidden', titleBarOverlay: bar(), icon: join(import.meta.dirname, '../../build/icon.png'), webPreferences: { preload: join(import.meta.dirname, '../preload/index.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: true } })
  guardLink(win.webContents, link)
  // Opens over the whole screen, still a window. F11 hides the task bar too.
  win.webContents.on('before-input-event', (e, k) => { if (k.type === 'keyDown' && k.key === 'F11') { e.preventDefault(); win?.setFullScreen(!win.isFullScreen()) } })
  win.once('ready-to-show', () => { win?.maximize(); win?.show(); if (settings.checkUpdates) void updates.check(); setTimeout(() => { importClaudeHistory(db, folder).then(n => { if (n) emit({ type: 'conversations' }) }, e => console.error(e)) }, 1500) })
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:\/\//i.test(url)) void shell.openExternal(url); return { action: 'deny' } })
  win.webContents.on('will-navigate', (e, url) => { if (!ours(url)) e.preventDefault() })
  let fell = 0 // the window can crash when the PC runs out of memory: answers go on here, so it is shown again, but not in a loop
  win.webContents.on('render-process-gone', (_e, d) => { if (d.reason === 'clean-exit' || Date.now() - fell < 10_000) return; fell = Date.now(); setTimeout(() => { if (win && !win.isDestroyed()) win.webContents.reload() }, 300) })
  win.on('closed', () => { win = null; browser.closeAll() })
  void (devUrl ? win.loadURL(devUrl) : win.loadFile(page))
}

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => { if (win?.isMinimized()) win.restore(); win?.focus() })
  app.on('window-all-closed', () => app.quit())
  if (app.isPackaged) Menu.setApplicationMenu(null)
  void app.whenReady().then(() => { try { start() } catch (e) { dialog.showErrorBox('NEXUS', (e as Error).message); app.exit(1) } })
}
