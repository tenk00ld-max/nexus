import { ArrowLeft, ExternalLink, FolderKanban, LogIn, MonitorDot, Plug, RotateCw, UserRound } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Connector } from '../../../shared/api.ts'
import { LINK_PARTITION } from '../../../shared/link.ts'
import { Button, Icon, Switch } from '../components/ui.tsx'
import { useT } from '../i18n.ts'
import { api, attempt, save, useNexus } from '../store.ts'

interface Guest extends HTMLElement { loadURL(u: string): Promise<void>; reload(): void; goBack(): void; canGoBack(): boolean; getURL(): string }
const PROJECT = /^\/projet\?id=[\w-]+/

/** The Link site as it is: the pixel office, tasks, messages, memory and the person's own account. NEXUS never sees the password. */
export function Link() {
  const t = useT(), [home, setHome] = useState<string | null>(null), box = useRef<HTMLDivElement>(null), guest = useRef<Guest | null>(null), [at, setAt] = useState('/'), [state, setState] = useState<'loading' | 'slow' | 'ready' | 'failed'>('loading'), [back, setBack] = useState(false)
  useEffect(() => { void attempt(api.linkAddress()).then(u => u && setHome(u)) }, [])
  useEffect(() => {
    if (!home) return
    // Made by hand: React leaves out the attributes it does not know on this element.
    const w = document.createElement('webview') as Guest; let slow = 0, failed = false
    const moved = () => { const u = new URL(w.getURL()); if (u.origin !== home) return; const path = u.pathname + u.search + u.hash; setAt(path); setBack(w.canGoBack()); if (!/^\/connexion/.test(path)) localStorage.linkAt = path; const p = PROJECT.exec(path); if (p) localStorage.linkProject = p[0] }
    const on = (n: string, f: (e: any) => void) => w.addEventListener(n, f)
    on('dom-ready', () => { w.style.background = '#fff' }) // like any browser, for a page that sets no colour
    on('did-start-loading', () => { failed = false; setState('loading'); clearTimeout(slow); slow = window.setTimeout(() => setState(s => s === 'loading' ? 'slow' : s), 5000) })
    on('did-stop-loading', () => { clearTimeout(slow); if (!failed) setState('ready') })
    on('did-fail-load', e => { if (e.isMainFrame && e.errorCode !== -3) { failed = true; clearTimeout(slow); setState('failed') } })
    on('did-navigate', moved); on('did-navigate-in-page', moved)
    w.setAttribute('partition', LINK_PARTITION); w.setAttribute('allowpopups', 'true'); w.setAttribute('aria-label', 'Link'); w.setAttribute('src', home + (/^\/[^/\\]/.test(localStorage.linkAt ?? '') ? localStorage.linkAt : '/projets')); w.className = 'size-full'
    guest.current = w; box.current!.append(w); return () => { clearTimeout(slow); w.remove(); guest.current = null }
  }, [home])
  const go = (path: string) => void guest.current?.loadURL(home + path).catch(() => {}), desk = localStorage.linkProject as string | undefined, onDesk = PROJECT.test(at)
  const place = 'press flex h-8 items-center gap-2 rounded-ctl px-2.5 text-[0.93rem] transition-colors hover:bg-text/7 aria-[current=page]:bg-text/9'
  return <div className="flex h-full flex-col px-3 pb-3">
    <div className="frame mb-2 flex flex-wrap items-center gap-x-1 gap-y-1 px-2 py-1.5">
      <Icon label={t('back')} disabled={!back} className="disabled:opacity-40" onClick={() => guest.current?.goBack()}><ArrowLeft size={16} /></Icon><Icon label={t('reload')} onClick={() => guest.current?.reload()}><RotateCw size={15} /></Icon>
      <nav aria-label="Link" className="ml-1 flex flex-wrap items-center gap-1">{desk && <button type="button" className={place} aria-current={onDesk ? 'page' : undefined} onClick={() => go(`${desk}#bureau`)}><MonitorDot size={16} className="text-accent" />{t('linkDesk')}</button>}<button type="button" className={place} aria-current={at.startsWith('/projets') ? 'page' : undefined} onClick={() => go('/projets')}><FolderKanban size={16} className="text-muted" />{t('linkProjects')}</button><button type="button" className={place} aria-current={at.startsWith('/profil') ? 'page' : undefined} onClick={() => go('/profil')}><UserRound size={16} className="text-muted" />{t('linkProfile')}</button></nav>
      <div className="ml-auto flex items-center gap-2"><ClaudeOnLink home={home} /><Icon label={t('inBrowser')} onClick={() => { if (home) window.open(home + at) }}><ExternalLink size={15} /></Icon></div>
    </div>
    <div ref={box} className="relative min-h-0 flex-1 overflow-hidden rounded-card border border-line bg-black">{(state === 'slow' || state === 'failed') && <div role="status" className="absolute inset-x-0 top-6 z-10 mx-auto w-fit max-w-[90%] frame flex items-center gap-4 px-5 py-3"><span>{t(state === 'slow' ? 'linkWakes' : 'linkFailed')}</span>{state === 'failed' && <Button kind="main" onClick={() => guest.current?.reload()}>{t('tryAgain')}</Button>}</div>}</div>
  </div>
}

/** Whether the Claude of NEXUS may use Link, and the way to join it to the account. */
function ClaudeOnLink({ home }: { home: string | null }) {
  const t = useT(), claude = useNexus(s => s.settings.claude), [found, setFound] = useState<Connector | null | undefined>(undefined), [round, setRound] = useState(0), [busy, setBusy] = useState(false)
  useEffect(() => { let on = true; if (home) api.connectors().then(l => { if (on) setFound(l.find(c => c.url.startsWith(`${home}/`)) ?? null) }, () => { if (on) setFound(null) }); return () => { on = false } }, [home, round])
  const allow = (name: string, on: boolean) => { const c = useNexus.getState().settings.claude; return save({ claude: { ...c, connectors: on || c.connectors, allowed: on ? [...new Set([...c.allowed, name])] : c.allowed.filter(a => a !== name) } }) }
  const signIn = (name: string) => { void attempt(api.signInConnector(name)); addEventListener('focus', () => setRound(n => n + 1), { once: true }) }
  const join = async () => { setBusy(true); if (await attempt(api.addConnector('link', `${home}/mcp`))) { await allow('link', true); signIn('link') } setBusy(false) }
  if (!found) return found === null ? <Button disabled={busy} onClick={join}><Plug size={15} />{t('linkJoin')}</Button> : null
  return <>{found.state === 'needs-auth' && <Button onClick={() => signIn(found.name)}><LogIn size={15} />{t('linkJoin')}</Button>}<span className="[&_label]:gap-2.5 [&_label]:py-0 text-[0.93rem]"><Switch label={t('linkClaude')} on={claude.connectors && claude.allowed.includes(found.name)} onChange={on => void allow(found.name, on)} /></span></>
}
