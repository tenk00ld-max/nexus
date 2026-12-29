import type { UpdateState } from '../shared/api.ts'

/** The part of electron-updater that NEXUS uses. */
export interface Updater {
  autoDownload: boolean; autoInstallOnAppQuit: boolean
  setFeedURL(o: { provider: 'github'; owner: string; repo: string }): void
  on(event: string, f: (x: any) => void): unknown
  checkForUpdates(): Promise<unknown>; downloadUpdate(): Promise<unknown>; quitAndInstall(silent: boolean, openAfter: boolean): void
}
/** Looks for a newer release on GitHub. Nothing is downloaded or installed until the person asks. */
export class Updates {
  private wanted = false
  state: UpdateState = { state: 'unset', version: null, percent: 0, detail: '' }
  constructor(private updater: Updater, repository: string, private emit: (s: UpdateState) => void, private busy: () => boolean = () => false) {
    const [owner, repo] = repository.split('/'); if (!owner || !repo) return
    this.state.state = 'idle'; updater.autoDownload = false; updater.autoInstallOnAppQuit = true; updater.setFeedURL({ provider: 'github', owner, repo })
    updater.on('checking-for-update', () => this.to({ state: 'checking' })); updater.on('update-not-available', () => this.to({ state: 'current' }))
    updater.on('update-available', (i: { version: string }) => this.to({ state: 'available', version: i.version }))
    updater.on('download-progress', (p: { percent: number }) => this.to({ state: 'downloading', percent: Math.round(p.percent) }))
    // Asked for once is enough: it restarts by itself, unless an answer is being written.
    updater.on('update-downloaded', () => { this.to({ state: 'ready', percent: 100 }); if (this.wanted && !this.busy()) setTimeout(() => this.updater.quitAndInstall(true, true), 1200) }); updater.on('error', (e: Error) => this.to({ state: 'error', detail: String(e?.message ?? e).split('\n')[0]!.slice(0, 200) }))
  }
  private to(s: Partial<UpdateState>) { this.state = { ...this.state, detail: '', ...s }; this.emit(this.state) }
  async check() { if (['unset', 'checking', 'downloading', 'ready'].includes(this.state.state)) return; await this.updater.checkForUpdates().catch(() => {}) } // the 'error' event tells why
  async install() {
    if (this.state.state === 'ready') return this.updater.quitAndInstall(true, true)
    if (this.state.state === 'available') { this.wanted = true; this.to({ state: 'downloading', percent: 0 }); await this.updater.downloadUpdate().catch(() => {}) }
  }
}
