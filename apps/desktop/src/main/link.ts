import { session, shell, type WebContents } from 'electron'
import { LINK_PARTITION } from '../shared/link.ts'

const outside = (url: string) => { if (/^https?:\/\//i.test(url)) void shell.openExternal(url) }

/** Link runs in a page of its own: its own cookies, no access to NEXUS or to files, and no other site inside it. */
export function guardLink(win: WebContents, link: string) {
  const home = new URL(link).origin, inside = (url: string) => { try { return new URL(url).origin === home } catch { return false } }, own = session.fromPartition(LINK_PARTITION)
  own.setPermissionRequestHandler((_w, p, ok) => ok(p === 'clipboard-sanitized-write')); own.setPermissionCheckHandler((_w, p) => p === 'clipboard-sanitized-write')
  win.on('will-attach-webview', (e, prefs, params) => {
    if (!inside(params.src ?? '') || params.partition !== LINK_PARTITION) return e.preventDefault()
    delete prefs.preload; Object.assign(prefs, { nodeIntegration: false, nodeIntegrationInSubFrames: false, contextIsolation: true, sandbox: true, webSecurity: true, webviewTag: false })
  })
  win.on('did-attach-webview', (_e, guest) => {
    const stay = (e: { preventDefault(): void }, url: string) => { if (!inside(url)) { e.preventDefault(); outside(url) } }
    guest.on('will-navigate', stay); guest.on('will-redirect', stay)
    guest.setWindowOpenHandler(({ url }) => { if (inside(url)) void guest.loadURL(url); else outside(url); return { action: 'deny' } })
  })
}
export const forgetLink = () => session.fromPartition(LINK_PARTITION).clearStorageData()
