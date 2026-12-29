import { isDark, themeVars } from '@nexus/core'
import { Bot, Brain, FolderKanban, Gem, MessagesSquare, PanelLeftClose, PanelLeftOpen, Plug, Settings2, WandSparkles, X, type LucideIcon } from 'lucide-react'
import { useEffect, useLayoutEffect, useState } from 'react'
import { Icon, Mark } from './components/ui.tsx'
import { explain, useT, type Key } from './i18n.ts'
import { load, open, useNexus, type View } from './store.ts'
import { Agents } from './views/Agents.tsx'
import { Integrations } from './views/Integrations.tsx'
import { Projects } from './views/Projects.tsx'
import { SettingsView } from './views/Settings.tsx'
import { Workspace } from './views/Workspace.tsx'

const Later = ({ title, text }: { title: Key; text: Key }) => { const t = useT(); return <div className="flex h-full flex-col justify-center px-12"><h1 className="title text-[2.1rem]">{t(title)}</h1><p className="mt-3 max-w-[52ch] text-[1.1rem]">{t(text)}</p><p className="mt-2 max-w-[52ch] text-muted">{t('laterNote')}</p></div> }
const NAV: { id: View; icon: LucideIcon; later?: boolean }[] = [{ id: 'workspace', icon: MessagesSquare }, { id: 'agents', icon: Bot }, { id: 'brain', icon: Brain, later: true }, { id: 'emerald', icon: Gem, later: true }, { id: 'projects', icon: FolderKanban }, { id: 'skills', icon: WandSparkles, later: true }, { id: 'integrations', icon: Plug }, { id: 'settings', icon: Settings2 }]
const narrow = matchMedia('(max-width: 760px)')

export function App() {
  const ready = useNexus(s => s.ready); useEffect(() => { void load() }, [])
  return ready ? <Shell /> : null
}
function Shell() {
  const t = useT(), { view, settings: { theme, language, person }, notice } = useNexus(), [folded, setFolded] = useState(() => localStorage.folded === '1'), [small, setSmall] = useState(narrow.matches), tight = folded || small
  useLayoutEffect(() => { const r = document.documentElement; for (const [k, v] of Object.entries(themeVars(theme))) r.style.setProperty(k, v); r.style.colorScheme = isDark(theme) ? 'dark' : 'light'; r.lang = language; r.classList.toggle('still', !theme.animations); r.classList.toggle('wallpapered', !!theme.wallpaper) }, [theme, language])
  useEffect(() => { localStorage.folded = folded ? '1' : '0' }, [folded])
  useEffect(() => {
    const f = () => setSmall(narrow.matches), key = (e: KeyboardEvent) => { if (!(e.ctrlKey || e.metaKey)) return; if (e.key === 'n') { e.preventDefault(); void open(null) } if (e.key === 'b') { e.preventDefault(); setFolded(x => !x) } }
    narrow.addEventListener('change', f); addEventListener('keydown', key); return () => { narrow.removeEventListener('change', f); removeEventListener('keydown', key) }
  }, [])
  useEffect(() => { if (!notice) return; const id = setTimeout(() => useNexus.setState({ notice: null }), 9000); return () => clearTimeout(id) }, [notice])
  const problem = notice && explain(language, notice)
  return <div className={`relative flex h-full ${theme.sidebar === 'right' ? 'flex-row-reverse' : ''}`}>
    {theme.wallpaper && <img alt="" src={theme.wallpaper} className="absolute inset-0 -z-10 size-full object-cover opacity-45" />}
    <nav aria-label="NEXUS" className={`glass flex shrink-0 flex-col border-line p-2.5 transition-[width] duration-300 ${theme.sidebar === 'right' ? 'border-l' : 'border-r'} ${tight ? 'w-15' : 'w-54'}`}>
      <div className="flex h-12 items-center gap-3 px-1.5"><Mark size={28} />{!tight && <span className="title text-[1.15rem] font-medium tracking-[0.12em]">NEXUS</span>}</div>
      <ul className="mt-4 flex-1 space-y-1">{NAV.map(({ id, icon: I, later }) => <li key={id}><button type="button" aria-current={view === id ? 'page' : undefined} aria-label={t(id)} title={tight ? t(id) : undefined} onClick={() => useNexus.setState({ view: id })} className={`flex h-9 w-full items-center gap-3 rounded-ctl px-2.5 transition-colors ${view === id ? 'bg-text/9 text-text' : 'text-muted hover:bg-text/5 hover:text-text'}`}><I size={18} strokeWidth={1.7} className={`shrink-0 ${view === id ? 'text-accent' : ''}`} />{!tight && <><span className="truncate">{t(id)}</span>{later && <span className="ml-auto text-[0.82rem] whitespace-nowrap text-muted">{t('later')}</span>}</>}</button></li>)}</ul>
      <div className={`flex items-center gap-2 ${tight ? 'flex-col' : ''}`}>{(person.photo || person.name) && <span className="flex min-w-0 flex-1 items-center gap-2.5 px-1">{person.photo && <img alt="" src={person.photo} className="size-7 rounded-full object-cover" />}{!tight && <span className="truncate">{person.name}</span>}</span>}{!small && <Icon label={t(folded ? 'expand' : 'collapse')} className={tight ? '' : 'ml-auto'} onClick={() => setFolded(!folded)}>{folded ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}</Icon>}</div>
    </nav>
    <main className="min-w-0 flex-1">{view === 'workspace' ? <Workspace /> : view === 'agents' ? <Agents /> : view === 'projects' ? <Projects /> : view === 'integrations' ? <Integrations /> : view === 'settings' ? <SettingsView /> : <Later title={view} text={`${view}Later`} />}</main>
    {problem && <div role="alert" className="rise absolute right-4 bottom-4 z-30 flex max-w-md items-start gap-3 rounded-card border border-accent/50 bg-surface py-3 pr-2 pl-4 shadow-2xl"><div>{problem.text}{problem.detail && <p className="text-[0.88rem] text-muted">{problem.detail}</p>}</div><Icon label={t('close')} onClick={() => useNexus.setState({ notice: null })}><X size={15} /></Icon></div>}
  </div>
}
