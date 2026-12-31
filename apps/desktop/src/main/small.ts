import { join } from 'node:path'
import { BrowserWindow, desktopCapturer, globalShortcut, ipcMain, screen } from 'electron'
import type { AccessAnswer, AccessAsk, Attachment, ChatEvent, Message, SendRequest, Settings } from '../shared/api.ts'
import { isLong, SMALL, type Desk, type Pane, type SmallApi } from '../shared/small.ts'
import { Panes, type Seen } from './panes.ts'

interface Home {
  settings(): Settings
  /** Loads one of the pages of NEXUS. */ load(w: BrowserWindow, page: string): void
  ours(url: string): boolean
  title(conversationId: string): { title: string; temporary: boolean } | null
  /** Brings NEXUS to the front, on a conversation. */ show(conversationId: string | null): void
  answer(askId: string, how: AccessAnswer): void
  stop(conversationId: string): void
  send(r: SendRequest): Promise<{ conversationId: string }>
  messages(conversationId: string): Message[]
  transcribe(sound: Float32Array): Promise<string>
  front(): boolean
}
/** The first words of an answer, without its signs. */
export const gist = (text: string) => text.replace(/```[\s\S]*?(```|$)/g, ' ').replace(/<[^>]*>?/g, ' ').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/^[#>\s*\-|]+/gm, ' ').replace(/[*_`#|]+/g, '').replace(/\s+/g, ' ').trim().replace(/^(.{110}\S*)\s.*$/, '$1…').slice(0, 200)

/** The buddy on the desktop and the quick bar: two windows of their own, over everything else. */
export class Small {
  private desk: BrowserWindow | null = null
  private bar: BrowserWindow | null = null
  private deskUp = false
  private away = false
  private works = new Map<string, Desk['works'][number]>()
  private asks: AccessAsk[] = []
  private news: Desk['news'] = null
  private count = 0
  private seen: Seen[] = []
  /** The conversation open in the quick bar. */
  private talk: string | null = null
  private keys = ''
  /** False when another program holds the keys. */
  keysFree = true
  private panes = new Panes(p => { this.seen = p; this.place() })

  constructor(private home: Home, private preload: string, private quiet = false) {
    ipcMain.handle('nexus:small', async (e, method: keyof SmallApi, args: unknown[]) => {
      const from = [this.desk, this.bar].find(w => w && !w.isDestroyed() && e.senderFrame === w.webContents.mainFrame); if (!from || !home.ours(e.senderFrame!.url) || !SMALL.includes(method)) return { ok: false, error: 'refused' }
      try { return { ok: true, value: await (this.api(from === this.desk)[method] as (...a: unknown[]) => unknown)(...args) } } catch (err) { return { ok: false, error: (err as Error).message } }
    })
    screen.on('display-metrics-changed', () => this.fit())
  }
  private api(desk: boolean): SmallApi {
    const mine = (id: unknown) => { if (desk || id !== null && id !== this.talk) throw new Error('refused') }
    return {
      ready: () => { if (desk) { this.deskUp = true; setTimeout(() => this.tell(), 60) } return desk ? this.state() : { fresh: false, settings: this.home.settings() } },
      over: on => { if (desk) this.desk?.setIgnoreMouseEvents(!on, { forward: true }) },
      open: id => { this.news = null; this.hideBar(); this.tell(); this.home.show(typeof id === 'string' ? id : null) },
      answer: (id, yes) => { const a = this.asks.find(x => x.id === id); if (!a || yes && isLong(a)) throw new Error('refused'); this.home.answer(a.id, yes ? 'once' : 'no') },
      seen: id => { if (this.news?.id === id) { this.news = null; this.tell() } },
      stop: id => this.home.stop(String(id)), quick: () => this.toggle(), hide: () => this.hideBar(),
      size: h => { if (!desk && this.bar) { const b = this.bar.getBounds(), room = screen.getDisplayMatching(b).workArea, height = Math.round(Math.max(90, Math.min(room.y + room.height - b.y - 12, Number(h) || 90))); if (height !== b.height) this.bar.setBounds({ ...b, height }) } },
      send: async r => { mine(r.conversationId); const s = await this.home.send({ conversationId: r.conversationId, projectId: null, text: String(r.text), attachments: r.attachments, model: null, spoken: !!r.spoken }); this.talk = s.conversationId; return s },
      messages: id => { mine(id); return this.home.messages(id) },
      picture: () => { mine(null); return this.picture() },
      transcribe: sound => { mine(null); return this.home.transcribe(sound) }
    }
  }

  // ---- what is going on
  hear(e: ChatEvent) {
    if (this.bar && this.talk && ('conversationId' in e && e.conversationId === this.talk || e.type === 'message' && e.message.conversationId === this.talk || e.type === 'gone')) this.bar.webContents.send('nexus:event', e)
    if (e.type === 'asks') { this.asks = e.asks; this.bar?.webContents.send('nexus:event', { type: 'asks', asks: e.asks.filter(a => a.conversationId === this.talk) }); return this.tell() }
    if (e.type === 'delta') { const w = this.works.get(e.conversationId); if (w && !w.writing) { w.writing = true; w.step = w.tool = null; this.tell() } return }
    if (e.type === 'trace') { const w = this.works.get(e.conversationId), last = e.trace.steps?.at(-1); if (w) { w.writing = false; w.step = e.trace.plan?.find(p => p.state === 'doing')?.text ?? last?.what ?? null; w.tool = e.trace.plan?.some(p => p.state === 'doing') ? null : last?.tool ?? null; this.tell() } return }
    if (e.type !== 'message' || e.message.role !== 'assistant') return
    const m = e.message, id = m.conversationId, about = this.home.title(id)
    if (m.status === 'streaming') { if (!this.works.has(id)) this.works.set(id, { id, title: about?.temporary ? '' : about?.title ?? '', since: m.createdAt, writing: false, step: null, tool: null }); return this.tell() }
    const was = this.works.get(id); if (was && e.message.status === 'done' && was.since > m.createdAt) return
    this.works.delete(id); const watched = !this.away || this.talk === id && this.bar?.isVisible()
    if (!watched && m.status !== 'stopped') this.news = { id: ++this.count, conversationId: id, title: about?.temporary ? '' : about?.title ?? '', text: about?.temporary || m.status === 'error' ? '' : gist(m.text), ok: m.status === 'done' }
    this.tell()
  }
  /** NEXUS is in front, or no longer. */
  leave(away: boolean) { if (this.away === away) return; this.away = away; if (!away) this.news = null; this.tell() }
  /** Whether the buddy is out of the main window. */
  get out() { const b = this.home.settings().buddy; return this.away && b.enabled && b.desktop }

  private state(): Desk {
    const { language, buddy, person, theme } = this.home.settings(), ask = buddy.tells ? this.asks[0] : undefined
    return { settings: { language, buddy, person, theme: { ...theme, wallpaper: null } }, roam: this.out && !this.covered(), works: [...this.works.values()], ask: ask ? { ...ask, what: isLong(ask) ? '' : ask.what, detail: '', long: isLong(ask), title: this.home.title(ask.conversationId)?.title ?? '' } : null, asks: this.asks.length, news: buddy.tells ? this.news : null }
  }
  /** A game or a video fills the screen: the buddy stays away, unless it has news. */
  private covered() { const f = this.seen.find(p => p.bare); if (!f) return false; const b = screen.dipToScreenRect(null, screen.getPrimaryDisplay().bounds); return f.left <= b.x && f.top <= b.y && f.right >= b.x + b.width && f.bottom >= b.y + b.height }
  tell() {
    const s = this.home.settings().buddy, wanted = s.enabled && this.away && (s.desktop || s.tells && (!!this.news || !!this.asks.length))
    if (!wanted) { this.panes.stop(); this.seen = []; if (this.desk?.isVisible()) { this.desk.webContents.send('nexus:desk', { ...this.state(), roam: false, news: null, ask: null }); this.desk.hide() } return }
    if (!this.desk) this.makeDesk()
    if (this.desk && this.deskUp) { this.desk.webContents.send('nexus:desk', this.state()); if (!this.desk.isVisible()) { this.fit(); this.desk.showInactive(); this.desk.setAlwaysOnTop(true, 'screen-saver') } }
    this.panes.start()
  }
  private makeDesk() {
    const { workArea } = screen.getPrimaryDisplay(), w = this.desk = new BrowserWindow({ ...workArea, show: false, frame: false, transparent: true, resizable: false, movable: false, focusable: false, skipTaskbar: true, hasShadow: false, fullscreenable: false, title: '', webPreferences: { preload: this.preload, sandbox: true, contextIsolation: true, nodeIntegration: false } })
    w.setIgnoreMouseEvents(true, { forward: true }); w.setAlwaysOnTop(true, 'screen-saver'); this.guard(w); this.deskUp = false
    w.on('closed', () => { if (this.desk === w) this.desk = null; this.panes.stop() }); w.webContents.on('render-process-gone', () => w.destroy())
    this.home.load(w, 'desk.html')
  }
  private fit() { if (this.desk && !this.desk.isDestroyed()) this.desk.setBounds(screen.getPrimaryDisplay().workArea); this.place() }
  private place() {
    if (!this.desk || this.desk.isDestroyed()) return; const at = this.desk.getBounds()
    const panes: Pane[] = this.seen.map(p => { const b = screen.screenToDipRect(null, { x: p.left, y: p.top, width: p.right - p.left, height: p.bottom - p.top }); return { id: p.id, left: b.x - at.x, top: b.y - at.y, right: b.x + b.width - at.x, bottom: b.y + b.height - at.y } })
    if (this.seen.length) this.desk.webContents.send('nexus:panes', panes); const hide = this.covered(); if (hide !== this.hidden) { this.hidden = hide; this.tell() }
  }
  private hidden = false
  private guard(w: BrowserWindow) { w.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); w.webContents.on('will-navigate', e => e.preventDefault()) }

  // ---- the quick bar
  /** Takes the keys the person chose. */
  bind() {
    const keys = this.home.settings().quick; if (keys === this.keys && this.keysFree) return; if (this.keys) globalShortcut.unregister(this.keys); this.keys = keys
    try { this.keysFree = !keys || this.quiet || globalShortcut.register(keys, () => this.toggle()) } catch { this.keysFree = false }
  }
  toggle() {
    if (this.bar?.isVisible() && this.bar.isFocused()) return this.hideBar()
    if (!this.bar) {
      const w = this.bar = new BrowserWindow({ width: 720, height: 150, show: false, frame: false, transparent: true, resizable: false, maximizable: false, fullscreenable: false, skipTaskbar: true, alwaysOnTop: true, title: 'NEXUS', webPreferences: { preload: this.preload, sandbox: true, contextIsolation: true, nodeIntegration: false } }); this.guard(w); w.setAlwaysOnTop(true, 'screen-saver')
      w.on('closed', () => { if (this.bar === w) { this.bar = null; this.talk = null } }); w.webContents.on('render-process-gone', () => w.destroy()); w.webContents.once('did-finish-load', () => this.openBar()); this.home.load(w, 'quick.html'); return
    }
    this.openBar()
  }
  private left = 0
  private openBar() {
    const w = this.bar!, a = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea, b = w.getBounds(), width = Math.min(720, a.width - 40), fresh = !!this.talk && Date.now() - this.left > 600_000 && !this.works.has(this.talk); if (fresh) this.talk = null
    w.setBounds({ width, height: b.height, x: Math.round(a.x + (a.width - width) / 2), y: Math.round(a.y + a.height * 0.2) }); w.webContents.send('nexus:open', { fresh, settings: this.home.settings() }); w.show(); w.focus()
  }
  private hideBar() { if (!this.bar?.isVisible()) return; this.left = Date.now(); this.bar.hide() }
  forgetTalk() { this.talk = null }
  /** The screen the bar is on, without the bar. */
  private async picture(): Promise<Attachment | null> {
    const w = this.bar!, d = screen.getDisplayMatching(w.getBounds()), k = Math.min(1, 1920 / (d.size.width * d.scaleFactor)), size = { width: Math.round(d.size.width * d.scaleFactor * k), height: Math.round(d.size.height * d.scaleFactor * k) }, desk = this.desk?.isVisible() ? this.desk : null
    w.setOpacity(0); desk?.setOpacity(0); await new Promise(r => setTimeout(r, 180))
    try { const all = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: size }), s = all.find(x => x.display_id === String(d.id)) ?? all[0]; return s && !s.thumbnail.isEmpty() ? { name: 'screen.jpg', kind: 'image', mime: 'image/jpeg', data: s.thumbnail.toJPEG(82).toString('base64') } : null } finally { w.setOpacity(1); desk?.setOpacity(1) }
  }
  close() { this.panes.stop(); if (this.keys && !this.quiet) globalShortcut.unregister(this.keys); this.desk?.destroy(); this.bar?.destroy() }
}
