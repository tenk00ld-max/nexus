import { BUBBLES, isDark, PANELS, themeVars } from '@nexus/core'
import { ArrowLeft, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { AccessElsewhere } from './components/AccessCard.tsx'
import { BuddyLayer } from './components/BuddyLayer.tsx'
import { Gear } from './components/Gear.tsx'
import { Launch } from './components/Launch.tsx'
import { Palette } from './components/Palette.tsx'
import { Preview } from './components/Work.tsx'
import { Secret } from './components/Secret.tsx'
import { Icon } from './components/ui.tsx'
import { explain, useT, type Key } from './i18n.ts'
import { load, open, useNexus } from './store.ts'
import { forgetWallpaper, paintWallpaper } from './wallpaper.ts'
import { Agents } from './views/Agents.tsx'
import { Claude } from './views/Claude.tsx'
import { Integrations } from './views/Integrations.tsx'
import { Link } from './views/Link.tsx'
import { Projects } from './views/Projects.tsx'
import { SettingsView } from './views/Settings.tsx'
import { Workspace } from './views/Workspace.tsx'

const Later = ({ title, text }: { title: Key; text: Key }) => { const t = useT(); return <div className="flex h-full flex-col items-start justify-center px-6"><div className="frame px-9 py-8"><h1 className="title text-[2.1rem]">{t(title)}</h1><p className="mt-3 max-w-[52ch] text-[1.1rem]">{t(text)}</p><p className="mt-2 max-w-[52ch] text-muted">{t('laterNote')}</p></div></div> }
export function App() {
  const ready = useNexus(s => s.ready); useEffect(() => { void load() }, [])
  return ready ? <Shell /> : null
}
/** The picture behind everything, with its own blur and light. */
function Wallpaper() {
  const { wallpaper, wallpaperBlur, wallpaperLight } = useNexus(s => s.settings.theme), ref = useRef<HTMLCanvasElement>(null), image = useRef<HTMLImageElement | null>(null), blur = useRef(wallpaperBlur); blur.current = wallpaperBlur
  const paint = () => { if (ref.current && image.current) paintWallpaper(ref.current, image.current, blur.current) }
  useEffect(() => { const i = new Image(); let on = true; i.onload = () => { if (!on) return; image.current = i; paint(); ref.current?.classList.add('there') }; ref.current?.classList.remove('there'); i.src = wallpaper!; return () => { on = false } }, [wallpaper]) // eslint-disable-line
  useEffect(() => { const id = requestAnimationFrame(paint); return () => cancelAnimationFrame(id) }, [wallpaperBlur]) // eslint-disable-line
  useEffect(() => { addEventListener('resize', paint); return () => { removeEventListener('resize', paint); forgetWallpaper() } }, []) // eslint-disable-line
  return <canvas ref={ref} aria-hidden className="wallpaper" style={{ '--light': wallpaperLight / 100 } as React.CSSProperties} />
}
function Shell() {
  const t = useT(), { view, settings: { theme, language, buddy }, notice } = useNexus()
  useLayoutEffect(() => { const r = document.documentElement; for (const [k, v] of Object.entries(themeVars(theme))) r.style.setProperty(k, v); r.style.colorScheme = isDark(theme) ? 'dark' : 'light'; r.lang = language; r.classList.toggle('still', !theme.animations); r.classList.toggle('wallpapered', !!theme.wallpaper); r.classList.toggle('right-bar', theme.sidebar === 'right'); for (const [p, all, v] of [['p', PANELS, theme.panels], ['b', BUBBLES, theme.bubbles]] as const) for (const x of all) r.classList.toggle(`${p}-${x}`, x === v) }, [theme, language])
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (!(e.ctrlKey || e.metaKey)) return; if (e.key === 'n') { e.preventDefault(); void open(null) } if (e.key === 'k') { e.preventDefault(); useNexus.setState(s => ({ palette: !s.palette })) } if (e.key === 'b') { e.preventDefault(); useNexus.setState(s => ({ history: !s.history })) } }
    addEventListener('keydown', key); return () => removeEventListener('keydown', key)
  }, [])
  useEffect(() => { if (!notice) return; const id = setTimeout(() => useNexus.setState({ notice: null }), 9000); return () => clearTimeout(id) }, [notice])
  const problem = notice && explain(language, notice), home = view === 'workspace'
  return <div className="relative h-full overflow-hidden">
    <div aria-hidden className={`backdrop s-${theme.wallpaper ? 'plain' : theme.backdrop}`} />
    {theme.wallpaper && <Wallpaper />}
    {buddy.enabled && <BuddyLayer />}
    {home ? <main className="h-full"><Workspace /></main> : <div className="flex h-full flex-col">
      <header className="drag chrome flex h-13 shrink-0 items-center gap-1 px-3"><button type="button" onClick={() => useNexus.setState({ view: 'workspace' })} className="back frame flex h-8 items-center gap-2 px-3 text-[0.93rem] text-muted transition-colors hover:text-text"><ArrowLeft size={16} />{t('workspace')}</button><Gear /></header>
      <main key={view} className="arrive min-h-0 flex-1">{view === 'agents' ? <Agents /> : view === 'projects' ? <Projects /> : view === 'claude' ? <Claude /> : view === 'integrations' ? <Integrations /> : view === 'link' ? <Link /> : view === 'settings' ? <SettingsView /> : <Later title={view} text={`${view}Later`} />}</main></div>}
    <AccessElsewhere />
    <Launch />
    <Palette />
    <Preview />
    <Secret />
    {problem && <div role="alert" className="rise absolute right-4 bottom-4 z-30 flex max-w-md items-start gap-3 rounded-card border border-accent/50 bg-solid/90 backdrop-blur-xl py-3 pr-2 pl-4 shadow-2xl"><div>{problem.text}{problem.detail && <p className="text-[0.88rem] text-muted">{problem.detail}</p>}</div><Icon label={t('close')} onClick={() => useNexus.setState({ notice: null })}><X size={15} /></Icon></div>}
  </div>
}
