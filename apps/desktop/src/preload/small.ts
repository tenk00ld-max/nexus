import { contextBridge, ipcRenderer } from 'electron'
import { SMALL } from '../shared/small.ts'

const api: Record<string, unknown> = Object.fromEntries(SMALL.map(m => [m, async (...args: unknown[]) => {
  const r = await ipcRenderer.invoke('nexus:small', m, args) as { ok: true; value: unknown } | { ok: false; error: string }
  if (!r.ok) throw new Error(r.error); return r.value
}]))
for (const [name, channel] of [['onDesk', 'desk'], ['onPanes', 'panes'], ['onOpen', 'open']] as const) api[name] = (f: (x: unknown) => void) => { ipcRenderer.on(`nexus:${channel}`, (_e, x) => f(x)) }
contextBridge.exposeInMainWorld('small', api)
// The shared parts of the interface listen for events too.
contextBridge.exposeInMainWorld('nexus', { onEvent: (f: (e: unknown) => void) => { ipcRenderer.on('nexus:event', (_e, x) => f(x)) } })
