import { readFile } from 'node:fs/promises'
import { extname, join, normalize, sep } from 'node:path'
import { BrowserWindow, ipcMain, protocol } from 'electron'

const MIME: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.json': 'application/json', '.css': 'text/css' }
/** The engine may only read what NEXUS came with. Alone on its own address, it may use several cores. */
const RULES = { 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'require-corp', 'cross-origin-resource-policy': 'same-origin', 'content-security-policy': "default-src 'none'; script-src 'self' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; connect-src 'self' blob: data:; base-uri 'none'; form-action 'none'" }
export const VOICE_SCHEME = { scheme: 'nexus-voice', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }

/** Turns speech into text with Whisper, in a hidden window, on this PC. Nothing is sent and nothing is kept. */
export class Voice {
  private win: BrowserWindow | null = null
  private up: Promise<void> | null = null
  private waiting = new Map<number, { ok(t: string): void; no(e: Error): void }>()
  private n = 0
  /** The graphics card let the engine down: the processor does it from now on. */
  private plain = false
  private idle: NodeJS.Timeout | undefined
  constructor(private preload: string, pages: string, models: string) {
    protocol.handle('nexus-voice', async q => {
      const u = new URL(q.url), path = decodeURIComponent(u.pathname), model = path.startsWith('/models/'), root = model ? models : pages, f = normalize(join(root, model ? path.slice(8) : path)); if (!f.startsWith(normalize(root) + sep)) return new Response('', { status: 403 })
      try { return new Response(new Uint8Array(await readFile(f)), { headers: { 'content-type': MIME[extname(f)] ?? 'application/octet-stream', ...RULES } }) } catch { return new Response('', { status: 404 }) }
    })
    ipcMain.on('nexus:heard', (e, id: number, text: string | null, error: string | null) => { if (e.sender !== this.win?.webContents) return; const w = this.waiting.get(id); this.waiting.delete(id); if (error !== null) w?.no(new Error('voice-failed')); else w?.ok(String(text)) })
  }
  /** Loads the engine before the person has finished talking. */
  wake() {
    return this.up ??= new Promise<void>((ok, no) => {
      const w = this.win = new BrowserWindow({ show: false, webPreferences: { preload: this.preload, sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } })
      const lost = () => { if (this.win !== w) return; this.win = null; this.up = null; for (const x of this.waiting.values()) x.no(new Error('voice-failed')); this.waiting.clear(); if (!w.isDestroyed()) w.destroy(); no(new Error('voice-failed')) }
      w.webContents.on('render-process-gone', () => { this.plain = true; lost() }); w.on('closed', lost); w.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); w.webContents.on('will-navigate', e => e.preventDefault())
      const ready = (e: Electron.IpcMainEvent, error: string | null) => { if (e.sender !== w.webContents) return; ipcMain.off('nexus:voice-ready', ready); if (error) { console.error('voice', error); lost() } else ok() }; ipcMain.on('nexus:voice-ready', ready)
      w.loadURL(`nexus-voice://engine/voice.html${this.plain ? '?plain' : ''}`).catch(lost)
    })
  }
  async write(sound: Float32Array, language: 'fr' | 'en'): Promise<string> {
    if (!(sound instanceof Float32Array) || sound.length > 16_000 * 31) throw new Error('voice-failed'); clearTimeout(this.idle); await this.wake()
    // Its gigabyte of memory is given back when nobody has spoken for a while.
    const id = ++this.n; try { return clean(sound.length ? await new Promise<string>((ok, no) => { this.waiting.set(id, { ok, no }); this.win!.webContents.send('nexus:hear', id, sound, language) }) : '') } finally { clearTimeout(this.idle); this.idle = setTimeout(() => this.close(), 600_000); this.idle.unref() }
  }
  close() { this.win?.destroy() }
}
/** Whisper fills silence with lines it saw under films. They are never what was said. */
export const clean = (t: string) => { const s = t.replace(/\[[^\]]*\]|\([^)]*\)|\*[^*]*\*|♪/g, '').replace(/\s+/g, ' ').trim(); return /^(sous-titr\w*.*|.*amara\.org.*|merci d['’]avoir regardé.*|thanks for watching.*|\W*)$/i.test(s) ? '' : s }
