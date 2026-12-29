import { contextBridge, ipcRenderer } from 'electron'
import { METHODS, type ChatEvent } from '../shared/api.ts'

const api: Record<string, unknown> = Object.fromEntries(METHODS.map(m => [m, async (...args: unknown[]) => {
  const r = await ipcRenderer.invoke('nexus', m, args) as { ok: true; value: unknown } | { ok: false; error: string }
  if (!r.ok) throw new Error(r.error); return r.value
}]))
api.onEvent = (f: (e: ChatEvent) => void) => {
  const l = (_: unknown, e: ChatEvent) => f(e); ipcRenderer.on('nexus:event', l); return () => { ipcRenderer.off('nexus:event', l) }
}
contextBridge.exposeInMainWorld('nexus', api)
