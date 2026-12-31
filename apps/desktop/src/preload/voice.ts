import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('ear', {
  ready: (error: string | null) => ipcRenderer.send('nexus:voice-ready', error),
  heard: (id: number, text: string | null, error: string | null) => ipcRenderer.send('nexus:heard', id, text, error),
  onSound: (f: (id: number, sound: Float32Array, language: string) => void) => { ipcRenderer.on('nexus:hear', (_e, id, sound, language) => f(id, sound, language)) }
})
