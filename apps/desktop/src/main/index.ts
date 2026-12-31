import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { basename, extname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { app, BrowserWindow, dialog, nativeImage, ipcMain, Menu, protocol, session, shell, type OpenDialogOptions } from 'electron'
import updater from 'electron-updater'
import { dress, gains, item, monthOf, parseTheme, progress } from '@nexus/core'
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
import { Small } from './small.ts'
import { Tools } from './tools.ts'
import { Voice, VOICE_SCHEME } from './voice.ts'
import { Updates } from './updates.ts'

/** "owner/name", written in by the build. Empty when the app was built without one. */
declare const __REPOSITORY__: string

const CRYSTAL = 'http://127.0.0.1:8765/index.html'

// Pages Claude makes are shown in a frame with an address of its own: no access to NEXUS, to files or to the internet.
protocol.registerSchemesAsPrivileged([{ scheme: 'nexus-page', privileges: { standard: true, secure: true } }, VOICE_SCHEME])
/** Tests point it at a stand-in. An installed NEXUS only knows the real one. */
const link = (!app.isPackaged && process.env.NEXUS_LINK) || LINK
const PAGE_RULES = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; form-action 'none'; base-uri 'none'"
const previews = new Map<string, string>()

let win: BrowserWindow | null = null
const page = join(import.meta.dirname, '../renderer/index.html'), testing = !app.isPackaged && !!process.env.NEXUS_STAY, devUrl = app.isPackaged ? undefined : process.env.ELECTRON_RENDERER_URL
const pageAt = (name: string) => join(import.meta.dirname, '../renderer', name)
const ours = (url: string, name = 'index.html') => devUrl ? url.startsWith(devUrl) : url.split(/[?#]/)[0] === pathToFileURL(pageAt(name)).href

function start() {
  const folder = app.getPath('userData'), emptyFolder = join(folder, 'chat'); mkdirSync(emptyFolder, { recursive: true })
  const db = new Database(join(folder, 'nexus.db')), version = app.getVersion()
  // Versions before 0.3.0 did not write down which one they were.
  const used = db.setting('language') !== undefined || db.setting('theme') !== undefined || db.conversations().length > 0
  let from = (db.setting('seenVersion') as string | undefined) ?? (used ? '0.1.0' : version); db.saveSetting('seenVersion', from)
  const read = (): Settings => { const s = defaults(app.getLocale().startsWith('fr') ? 'fr' : 'en') as any; for (const k of Object.keys(s)) { const v = db.setting(k); if (v !== undefined) s[k] = v } return revive(s) }
  let settings = read()
  const save = (patch: Partial<Settings>) => { for (const [k, v] of Object.entries(patch)) db.saveSetting(k, v); return settings = { ...settings, ...patch } }
  const emit = (e: ChatEvent) => { win?.webContents.send('nexus:event', e); small?.hear(e); if (e.type === 'message' && e.message.role === 'assistant' && e.message.status === 'done') grow(); if (e.type === 'asks' && e.asks.length && !win?.isFocused()) win?.flashFrame(true) }
  let small: Small | undefined
  /** Levels follow from what was done. New items are put on where there is room. */
  const grow = () => {
    const now = progress(db.xp()), was = db.setting('level') as number | undefined, gained = gains(was ?? now.level, now.level); if (was !== now.level) db.saveSetting('level', now.level)
    const wears = dress(settings.buddy.wears, gained), changed = gained.length > 0; if (changed) save({ buddy: { ...settings.buddy, wears } })
    win?.webContents.send('nexus:event', { type: 'progress', progress: now, gained: gained.map(i => i.id), settings: changed ? settings : null } satisfies ChatEvent); if (changed) small?.tell()
  }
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
  // 1.0.0 gives the buddy levels: what was already done counts, and it arrives dressed.
  if (db.setting('level') === undefined) { const { level } = progress(db.xp()); db.saveSetting('level', level); if (level > 1) save({ buddy: { ...settings.buddy, wears: dress({}, gains(0, level)) } }) }
  const months = () => [...new Set(db.deeds().map(d => monthOf(d.at)))].sort().reverse(), voice = new Voice(join(import.meta.dirname, '../preload/voice.cjs'), join(import.meta.dirname, '../renderer'), app.isPackaged ? join(process.resourcesPath, 'voice') : join(import.meta.dirname, '../../voice'))
  const tellAway = () => win?.webContents.send('nexus:event', { type: 'away', away: !!small?.out } satisfies ChatEvent)
  const made = (id: string, i: number) => { const f = db.message(String(id)).trace?.files[i]; if (!f || !existsSync(f)) throw new Error('file-gone'); return f }
  const MIME: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.webm': 'video/webm' }
  const sure = async (message: string, yes: string, detail = '') => (await dialog.showMessageBox(win!, { type: 'warning', message, detail, noLink: true, buttons: [fr() ? 'Annuler' : 'Cancel', yes], defaultId: 0, cancelId: 0 })).response === 1

  const api: NexusApi = {
    settings: () => settings,
    saveSettings: p => { const ok = checkPatch(p), { level } = progress(db.xp()); if (ok.buddy && Object.values(ok.buddy.wears).some(id => id && item(id)!.level > level)) throw new Error('locked'); const s = save(ok); if (p.theme) win?.setTitleBarOverlay?.(bar()); if (p.buddy || p.theme || p.language || p.person) { small?.tell(); tellAway() } if (p.quick !== undefined) small?.bind(); return s },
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
    async eraseData() { if (!await sure(fr() ? 'Effacer toutes les conversations, tous les projets et tous les réglages de ce PC, et se déconnecter de Link ? C’est définitif.' : 'Erase every conversation, project and setting on this PC, and sign out of Link? This cannot be undone.', fr() ? 'Tout effacer' : 'Erase everything')) return false; chat.stopAll(); db.erase(); small?.forgetTalk(); await forgetLink(); await browser.forget(); from = version; db.saveSetting('seenVersion', version); db.saveSetting('glass', true); db.saveSetting('opClaude', true); db.saveSetting('level', 1); settings = read(); small?.bind(); return true },
    async fileData(id, i) { const f = made(id, i), mime = MIME[extname(f).toLowerCase()]; return mime && statSync(f).size < 40e6 ? `data:${mime};base64,${readFileSync(f).toString('base64')}` : null },
    // Pages, pictures and videos open in their usual program. Anything that could run is only shown in its folder.
    async openFile(id, i) { const f = made(id, i); if (['site', 'image', 'video'].includes(kindOf(f)) || /\.(txt|md|pdf|csv)$/i.test(f)) { const e = await shell.openPath(f); if (e) throw new Error(e) } else shell.showItemInFolder(f) },
    showFile: (id, i) => shell.showItemInFolder(made(id, i)),
    async openPage(html) { const f = join(emptyFolder, 'preview.html'); writeFileSync(f, String(html).slice(0, 5e6)); const e = await shell.openPath(f); if (e) throw new Error(e) },
    async saveText(name, text) { const { filePath } = await dialog.showSaveDialog(win!, { defaultPath: basename(String(name)) }); if (!filePath) return false; writeFileSync(filePath, String(text)); return true },
    news: () => changesSince(from, version), newsSeen: () => { from = version; db.saveSetting('seenVersion', version) },
    fetchSkin: p => fetchSkin(String(p)), progress: () => progress(db.xp()), month: m => { if (!/^\d{4}-\d{2}$/.test(String(m))) throw new Error('refused'); return db.month(m) }, months,
    // Shown by itself once, when a new month begins and the last one had something in it.
    monthDue: () => { const now = new Date(), last = monthOf(+new Date(now.getFullYear(), now.getMonth(), 0)); return db.setting('monthSeen') === last || db.month(last).sent < 5 ? null : last }, monthSeen: m => db.saveSetting('monthSeen', String(m).slice(0, 7)),
    async savePicture(name, png) { const i = nativeImage.createFromDataURL(String(png)); if (i.isEmpty()) throw new Error('unreadable-file'); const { filePath } = await dialog.showSaveDialog(win!, { defaultPath: join(app.getPath('pictures'), basename(String(name))), filters: [{ name: 'PNG', extensions: ['png'] }] }); if (!filePath) return false; writeFileSync(filePath, i.toPNG()); return true },
    transcribe: s => voice.write(s, settings.language), quickWorks: () => small?.keysFree ?? true,
    updateState: () => updates.state, checkForUpdate: () => updates.check(), installUpdate: () => updates.install(),
    about: () => ({ version: app.getVersion(), dataFolder: folder })
  }
  ipcMain.handle('nexus', async (e, method: keyof NexusApi, args: unknown[]) => {
    if (e.senderFrame !== win?.webContents.mainFrame || !ours(e.senderFrame!.url) || !METHODS.includes(method)) return { ok: false, error: 'refused' }
    try { return { ok: true, value: await (api[method] as (...a: unknown[]) => unknown)(...args) } } catch (err) { return { ok: false, error: (err as Error).message } }
  })
  app.on('before-quit', () => { chat.stopAll(); browser.closeAll(); small?.close(); voice.close(); tools.close(); db.forgetTemporary() })

  protocol.handle('nexus-page', q => { const page = previews.get(new URL(q.url).hostname); return new Response(page ?? '', { status: page === undefined ? 404 : 200, headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': PAGE_RULES } }) })
  session.defaultSession.setPermissionRequestHandler((_w, p, ok, d) => ok(p === 'clipboard-sanitized-write' || p === 'media' && ours(_w.getURL(), _w === win?.webContents ? 'index.html' : 'quick.html') && (d as Electron.MediaAccessPermissionRequest).mediaTypes?.join() === 'audio')) // the microphone, never the camera
  win = new BrowserWindow({ width: 1320, height: 860, minWidth: 420, minHeight: 520, show: false, backgroundColor: settings.theme.colors.bg, title: 'NEXUS', titleBarStyle: 'hidden', titleBarOverlay: bar(), icon: join(import.meta.dirname, '../../build/icon.png'), webPreferences: { preload: join(import.meta.dirname, '../preload/index.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: true } })
  guardLink(win.webContents, link)
  // Opens over the whole screen, still a window. F11 hides the task bar too.
  win.webContents.on('before-input-event', (e, k) => { if (k.type === 'keyDown' && k.key === 'F11') { e.preventDefault(); win?.setFullScreen(!win.isFullScreen()) } })
  win.once('ready-to-show', () => { win?.maximize(); win?.show(); if (settings.checkUpdates) void updates.check(); setTimeout(() => { importClaudeHistory(db, folder).then(n => { if (n) emit({ type: 'conversations' }) }, e => console.error(e)) }, 1500) })
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:\/\//i.test(url)) void shell.openExternal(url); return { action: 'deny' } })
  win.webContents.on('will-navigate', (e, url) => { if (!ours(url)) e.preventDefault() })
  let fell = 0 // the window can crash when the PC runs out of memory: answers go on here, so it is shown again, but not in a loop
  win.webContents.on('render-process-gone', (_e, d) => { if (d.reason === 'clean-exit' || Date.now() - fell < 10_000) return; fell = Date.now(); setTimeout(() => { if (win && !win.isDestroyed()) win.webContents.reload() }, 300) })
  win.on('closed', () => { win = null; browser.closeAll(); small?.close(); voice.close() })
  void (devUrl ? win.loadURL(devUrl) : win.loadFile(page))

  small = new Small({
    settings: () => settings, load: (w, name) => void (devUrl ? w.loadURL(`${devUrl}/${name}`) : w.loadFile(pageAt(name))).catch(() => {}), ours: url => ours(url, 'desk.html') || ours(url, 'quick.html'),
    title: id => { try { const c = db.conversation(id); return { title: c.title, temporary: c.temporary } } catch { return null } },
    show: id => { if (!win) return; if (win.isMinimized()) win.restore(); win.show(); win.focus(); if (id) win.webContents.send('nexus:event', { type: 'show', conversationId: id } satisfies ChatEvent) },
    answer: (id, how) => chat.answerAsk(id, how), stop: id => chat.stop(id), send: r => chat.send(r), messages: id => db.messages(id), transcribe: s => voice.write(s, settings.language), front: () => !!win?.isFocused()
  }, join(import.meta.dirname, '../preload/small.cjs'), testing)
  small.bind()
  // Out of sight, out on the desktop. A short wait: moving between two windows of NEXUS is not leaving.
  const check = (gone = !win?.isFocused()) => { small?.leave(gone); tellAway() }
  if (testing) { app.on('nexus-away' as 'activate', ((_e: unknown, gone: boolean) => check(gone)) as never); app.on('nexus-quick' as 'activate', () => small?.toggle()) }
  else { win.on('blur', () => setTimeout(() => { if (win && !win.isDestroyed()) check() }, 350)); win.on('focus', () => check()) }
}

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => { if (win?.isMinimized()) win.restore(); win?.focus() })
  app.on('window-all-closed', () => app.quit())
  if (app.isPackaged) Menu.setApplicationMenu(null)
  void app.whenReady().then(() => { try { start() } catch (e) { dialog.showErrorBox('NEXUS', (e as Error).message); app.exit(1) } })
}
