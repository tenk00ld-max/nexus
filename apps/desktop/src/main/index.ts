import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { app, BrowserWindow, dialog, ipcMain, Menu, session, shell, type OpenDialogOptions } from 'electron'
import updater from 'electron-updater'
import { parseTheme } from '@nexus/core'
import { METHODS, type ChatEvent, type NexusApi, type Settings } from '../shared/api.ts'
import { Chat } from './chat.ts'
import { claudeCode } from './claude-code.ts'
import { Database } from './db.ts'
import { ollama } from './ollama.ts'
import { checkPatch, defaults, revive } from './settings.ts'
import { fetchSkin } from './skins.ts'
import { Updates } from './updates.ts'

/** "owner/name", written in by the build. Empty when the app was built without one. */
declare const __REPOSITORY__: string

let win: BrowserWindow | null = null
const page = join(import.meta.dirname, '../renderer/index.html'), devUrl = app.isPackaged ? undefined : process.env.ELECTRON_RENDERER_URL
const ours = (url: string) => devUrl ? url.startsWith(devUrl) : url.split(/[?#]/)[0] === pathToFileURL(page).href

function start() {
  const folder = app.getPath('userData'), emptyFolder = join(folder, 'chat'); mkdirSync(emptyFolder, { recursive: true })
  const db = new Database(join(folder, 'nexus.db'))
  const read = (): Settings => { const s = defaults(app.getLocale().startsWith('fr') ? 'fr' : 'en') as any; for (const k of Object.keys(s)) { const v = db.setting(k); if (v !== undefined) s[k] = v } return revive(s) }
  let settings = read()
  const save = (patch: Partial<Settings>) => { for (const [k, v] of Object.entries(patch)) db.saveSetting(k, v); return settings = { ...settings, ...patch } }
  const emit = (e: ChatEvent) => win?.webContents.send('nexus:event', e)
  const updates = new Updates(updater.autoUpdater, app.isPackaged ? __REPOSITORY__ : '', update => emit({ type: 'update', update }))
  const bar = () => { const c = settings.theme.colors; return { color: '#00000000', symbolColor: c.text, height: 44 } }
  const providers = [claudeCode({ path: () => settings.claudePath, emptyFolder }), ollama(() => settings.ollamaUrl)]
  const chat = new Chat(db, providers, () => settings, emit), fr = () => settings.language === 'fr'
  const open = async (o: OpenDialogOptions) => (await dialog.showOpenDialog(win!, o)).filePaths[0]
  const write = async (name: string, data: unknown) => { const { filePath } = await dialog.showSaveDialog(win!, { defaultPath: name, filters: [{ name: 'JSON', extensions: ['json'] }] }); if (!filePath) return false; writeFileSync(filePath, JSON.stringify(data, null, 2)); return true }
  const sure = async (message: string, yes: string) => (await dialog.showMessageBox(win!, { type: 'warning', message, buttons: [fr() ? 'Annuler' : 'Cancel', yes], defaultId: 0, cancelId: 0 })).response === 1

  const api: NexusApi = {
    settings: () => settings,
    saveSettings: p => { const s = save(checkPatch(p)); if (p.theme) win?.setTitleBarOverlay?.(bar()); return s },
    async pickClaude() { const f = await open({ properties: ['openFile'], filters: process.platform === 'win32' ? [{ name: 'Claude Code', extensions: ['exe', 'cmd'] }] : [] }); return f ? save({ claudePath: f }) : settings },
    forgetClaude: () => save({ claudePath: null }),
    status: () => Promise.all(providers.map(p => settings.integrations[p.id] ? p.status() : { id: p.id, state: 'off' as const, detail: '', version: null })),
    models: () => chat.models(),
    conversations: () => db.conversations(), searchConversations: t => db.search(String(t).slice(0, 200)), messages: id => db.messages(id),
    editConversation: (id, p) => { if (p.projectId !== undefined) db.setSession(id, null); return db.editConversation(id, p) },
    deleteConversation: id => { chat.stop(id); db.deleteConversation(id) },
    send: r => chat.send(r), retry: (id, m) => chat.retry(id, m), stop: id => chat.stop(id),
    previewRoute: (t, m, v) => chat.preview(t, m, v), routes: () => db.routes(), clearRoutes: () => db.clearRoutes(),
    optimizeLocally: (t, m) => chat.optimizeLocally(t, m),
    projects: () => db.projects(), saveProject: p => db.saveProject(p),
    async pickProjectFolder(id) { const f = await open({ properties: ['openDirectory'] }); return f ? db.setProjectFolder(id, f) : db.project(id) },
    forgetProjectFolder: id => db.setProjectFolder(id, null), deleteProject: id => db.deleteProject(id),
    exportTheme: t => write(`${parseTheme(t).name}.nexus-theme.json`, parseTheme(t)),
    async importTheme() { const f = await open({ properties: ['openFile'], filters: [{ name: 'NEXUS', extensions: ['json'] }] }); return f ? parseTheme(JSON.parse(readFileSync(f, 'utf8'))) : null },
    exportData: () => write('nexus-data.json', { app: 'NEXUS', version: app.getVersion(), ...db.dump(), settings }),
    async eraseData() { if (!await sure(fr() ? 'Effacer toutes les conversations, tous les projets et tous les réglages de ce PC ? C’est définitif.' : 'Erase every conversation, project and setting on this PC? This cannot be undone.', fr() ? 'Tout effacer' : 'Erase everything')) return false; chat.stopAll(); db.erase(); settings = read(); return true },
    fetchSkin: p => fetchSkin(String(p)), updateState: () => updates.state, checkForUpdate: () => updates.check(), installUpdate: () => updates.install(),
    about: () => ({ version: app.getVersion(), dataFolder: folder })
  }
  ipcMain.handle('nexus', async (e, method: keyof NexusApi, args: unknown[]) => {
    if (e.senderFrame !== win?.webContents.mainFrame || !ours(e.senderFrame!.url) || !METHODS.includes(method)) return { ok: false, error: 'refused' }
    try { return { ok: true, value: await (api[method] as (...a: unknown[]) => unknown)(...args) } } catch (err) { return { ok: false, error: (err as Error).message } }
  })
  app.on('before-quit', () => chat.stopAll())

  session.defaultSession.setPermissionRequestHandler((_w, p, ok) => ok(p === 'clipboard-sanitized-write'))
  win = new BrowserWindow({ width: 1320, height: 860, minWidth: 420, minHeight: 520, show: false, backgroundColor: settings.theme.colors.bg, title: 'NEXUS', titleBarStyle: 'hidden', titleBarOverlay: bar(), icon: join(import.meta.dirname, '../../build/icon.png'), webPreferences: { preload: join(import.meta.dirname, '../preload/index.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false } })
  // Opens over the whole screen, still a window. F11 hides the task bar too.
  win.webContents.on('before-input-event', (e, k) => { if (k.type === 'keyDown' && k.key === 'F11') { e.preventDefault(); win?.setFullScreen(!win.isFullScreen()) } })
  win.once('ready-to-show', () => { win?.maximize(); win?.show(); if (settings.checkUpdates) void updates.check() })
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:\/\//i.test(url)) void shell.openExternal(url); return { action: 'deny' } })
  win.webContents.on('will-navigate', (e, url) => { if (!ours(url)) e.preventDefault() })
  win.on('closed', () => { win = null })
  void (devUrl ? win.loadURL(devUrl) : win.loadFile(page))
}

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => { if (win?.isMinimized()) win.restore(); win?.focus() })
  app.on('window-all-closed', () => app.quit())
  if (app.isPackaged) Menu.setApplicationMenu(null)
  void app.whenReady().then(() => { try { start() } catch (e) { dialog.showErrorBox('NEXUS', (e as Error).message); app.exit(1) } })
}
