import { AppWindow, Code2, Download, ExternalLink, File, FolderOpen, Globe, Image, Link2, PanelLeft, PanelRight, Play, type LucideIcon } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { kindOf, pieces, type Kind } from '../../../shared/made.ts'
import { rememberSkills } from '../commands.ts'
import { useT, type Key } from '../i18n.ts'
import { shownText } from './Work.tsx'
import { api, attempt, save, useNexus } from '../store.ts'
import { Button, Icon, Switch } from './ui.tsx'

const ICON: Record<Kind, LucideIcon> = { site: Globe, image: Image, video: Play, app: AppWindow, code: Code2, file: File, link: Link2 }
interface Made { key: string; kind: Kind; name: string; text?: string; file?: [id: string, index: number] }

const Block = ({ title, children }: { title: string; children: ReactNode }) => <section className="border-t border-line px-4 py-4 first:border-0"><h3 className="mb-2 font-semibold">{title}</h3>{children}</section>
const Line = ({ name, children }: { name: string; children: ReactNode }) => <div className="flex justify-between gap-4 py-0.5"><dt className="shrink-0 text-muted">{name}</dt><dd className="min-w-0 text-right wrap-anywhere select-text">{children}</dd></div>
const Tags = ({ names }: { names: string[] }) => <ul className="flex flex-wrap gap-1.5">{names.map(n => <li key={n} className="rounded-full border border-secondary/50 px-2.5 text-[0.88rem] leading-6 wrap-anywhere">{n}</li>)}</ul>

function Item({ m }: { m: Made }) {
  const t = useT(), I = ICON[m.kind], [data, setData] = useState<string | null>(m.text !== undefined && m.kind === 'image' ? `data:image/svg+xml;utf8,${encodeURIComponent(m.text)}` : null), [id, index] = m.file ?? []
  useEffect(() => { if (id && (m.kind === 'image' || m.kind === 'video')) api.fileData(id, index!).then(setData, () => {}) }, [id, index, m.kind])
  const main = () => void (m.file ? attempt(api.openFile(...m.file)) : m.kind === 'link' ? window.open(m.text) : m.kind === 'site' ? useNexus.setState({ preview: { html: m.text!, name: m.name } }) : attempt(api.saveText(m.name, m.text!)))
  return <li className="overflow-hidden rounded-card border border-line bg-surface">
    {data && (m.kind === 'video' ? <video controls src={data} className="max-h-44 w-full bg-bg" /> : <img alt={m.name} src={data} className="max-h-44 w-full bg-bg/40 object-contain" />)}
    <div className="flex items-center gap-2 py-1.5 pr-1 pl-3"><I size={16} className="shrink-0 text-accent" /><span className="min-w-0 flex-1 truncate" title={m.name}>{m.name}</span>
      {(m.kind === 'site' || m.kind === 'link' || (m.file && ['image', 'video'].includes(m.kind))) && <Icon label={`${t('open')} ${m.name}`} onClick={main}><ExternalLink size={15} /></Icon>}
      {m.file ? <Icon label={`${t('showInFolder')} ${m.name}`} onClick={() => attempt(api.showFile(...m.file!))}><FolderOpen size={15} /></Icon> : m.kind !== 'link' && <Icon label={`${t('saveAs')} ${m.name}`} onClick={() => attempt(api.saveText(m.name, m.text!))}><Download size={15} /></Icon>}</div></li>
}
/** Where the AI works, what it used and what it made. Only what the program itself reported. */
export function Panel({ open, flipped, onClose }: { open: boolean; flipped: boolean; onClose: () => void }) {
  const t = useT(), { messages, settings: { claude }, models } = useNexus(), answers = messages.filter(m => m.role === 'assistant'), last = answers.at(-1), trace = answers.findLast(m => m.trace)?.trace
  const skills = [...new Set(answers.flatMap(m => m.trace?.skills ?? []))], used = new Set(answers.flatMap(m => m.trace?.connectors.filter(c => c.used).map(c => c.name) ?? [])), isClaude = trace?.program === 'Claude Code'
  const total = answers.reduce((a, m) => ({ n: a.n + (m.trace?.spent ? m.trace.spent.read + m.trace.spent.cached + m.trace.spent.written : 0), cached: a.cached + (m.trace?.spent?.cached ?? 0) }), { n: 0, cached: 0 }); useEffect(() => { if (trace?.known) rememberSkills(trace.known) }, [trace?.known.length])
  const seen = trace?.connectors ?? [], connectors = [...seen, ...claude.allowed.filter(a => !seen.some(c => c.name === a)).map(name => ({ name, state: '', used: false }))]
  const written = answers.map(m => m.status === 'streaming' ? '' : m.text).join('\0')
  const made = useMemo(() => {
    const all: Made[] = [], files = new Set<string>(); let count = 0
    for (const m of answers) {
      m.trace?.files.forEach((f, i) => { if (!files.has(f)) { files.add(f); all.push({ key: f, kind: kindOf(f), name: f.split(/[\\/]/).at(-1)!, file: [m.id, i] }) } })
      if (m.status !== 'streaming') { const p = pieces(shownText(m.text), count); count += p.length; p.forEach((x, i) => all.push({ key: `${m.id}-${i}`, ...x })) }
    }
    return all.reverse()
  }, [written, answers.map(m => m.trace?.files.length).join()])
  return <aside data-wall inert={!open} aria-label={t('panel')} className={`drawer broad ${flipped ? 'at-left border-r' : 'at-right border-l'} ${open ? '' : 'shut'} glass flex w-78 shrink-0 flex-col border-line text-[0.93rem] max-[1180px]:absolute max-[1180px]:inset-y-0 max-[1180px]:z-10 max-[1180px]:bg-panel!`}>
    <header className={`drag ${flipped ? '' : 'chrome'} flex h-13 shrink-0 items-center gap-2 pr-3 pl-4`}><h2 className="flex-1 truncate font-medium">{t('panel')}</h2><Icon label={t('hidePanel')} onClick={onClose}>{flipped ? <PanelLeft size={17} /> : <PanelRight size={17} />}</Icon></header>
    <div className="min-h-0 flex-1 overflow-y-auto pb-6">
      <Block title={t('environment')}>{trace ? <dl><Line name={t('software')}>{trace.program} {trace.version}</Line><Line name={t('model')}>{models.find(m => m.id === last?.model)?.name ?? last?.model?.split('/').slice(1).join('/')}</Line><Line name={t('folder')}>{trace.folder ?? t('noFolder')}</Line>{total.n > 0 && <Line name={t('tok')}><span title={`${total.cached.toLocaleString()} ${t('tokCached')}`}>{total.n.toLocaleString()}</span></Line>}<Line name={t('tools')}>{trace.tools.join(', ') || t('none')}</Line></dl> : <p className="text-muted">{t('envEmpty')}</p>}</Block>
      <Block title={t('skills')}>{skills.length ? <><p className="mb-1.5 text-muted">{t('usedHere')}</p><Tags names={skills} /></> : <p className="text-muted">{t(claude.skills ? 'noSkillUsed' : 'skillsOff')}</p>}
        {isClaude && trace.known.length > 0 && <details className="mt-2"><summary className="cursor-pointer text-muted hover:text-text">{trace.known.length} {t('available')}</summary><div className="mt-2"><Tags names={trace.known} /></div></details>}</Block>
      <Block title={t('connectors')}>{!claude.connectors ? <p className="text-muted">{t('connectorsOff')}</p> : !connectors.length ? <p className="text-muted">{t('connectorsEmpty')}</p> : <><p className="mb-1 text-muted">{t('allowHint')}</p>{connectors.map(c => <Switch key={c.name} label={c.name} hint={[used.has(c.name) && t('usedHere'), c.state && (c.state === 'connected' ? t('s.ready') : c.state === 'needs-auth' ? t('needsAuth') : c.state)].filter(Boolean).join(', ')} on={claude.allowed.includes(c.name)} onChange={on => save({ claude: { ...claude, allowed: on ? [...claude.allowed, c.name] : claude.allowed.filter(a => a !== c.name) } })} />)}</>}
        {(!claude.connectors || !claude.skills) && <Button className="mt-3" onClick={() => useNexus.setState({ view: 'integrations' })}>{t('chooseAllowed')}</Button>}</Block>
      <Block title={`${t('made')}${made.length ? ` (${made.length})` : ''}`}>{made.length ? <ul className="space-y-2">{made.map(m => <Item key={m.key} m={m} />)}</ul> : <p className="text-muted">{t('madeEmpty')}</p>}</Block>
    </div></aside>
}
