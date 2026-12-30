import { Ghost, PanelLeft, PanelRight, Pencil, Pin, PinOff, Plus, Search, Trash2 } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import type { Conversation } from '../../../shared/api.ts'
import { AccessCard } from '../components/AccessCard.tsx'
import { DRAGGED, FileIt, Group, NewCategory } from '../components/Categories.tsx'
import { addFiles, Composer } from '../components/Composer.tsx'
import { Gear } from '../components/Gear.tsx'
import { MessageView } from '../components/MessageView.tsx'
import { Panel } from '../components/Panel.tsx'
import { Button, Hole, Icon, Mark, Sure } from '../components/ui.tsx'
import { useT, type Key } from '../i18n.ts'
import { api, attempt, open, planName, useDraft, useNexus } from '../store.ts'

const replace = (c: Conversation) => useNexus.setState(s => ({ conversations: s.conversations.map(x => x.id === c.id ? c : x) }))
function Item({ c, i }: { c: Conversation; i: number }) {
  const t = useT(), active = useNexus(s => s.active === c.id), asks = useNexus(s => s.asks.some(a => a.conversationId === c.id)), project = useNexus(s => s.projects.find(p => p.id === c.projectId)?.name), [name, setName] = useState<string | null>(null)
  const rename = async () => { if (name?.trim() && name !== c.title) { const r = await attempt(api.editConversation(c.id, { title: name })); if (r) replace(r) } setName(null) }
  if (name !== null) return <li><input autoFocus aria-label={t('rename')} value={name} onChange={e => setName(e.target.value)} onBlur={rename} onKeyDown={e => { if (e.key === 'Enter') void rename(); if (e.key === 'Escape') setName(null) }} className="field" /></li>
  return <li draggable onDragStart={e => e.dataTransfer.setData(DRAGGED, c.id)} style={{ '--i': Math.min(i, 14) } as CSSProperties} className={`fan group relative rounded-ctl transition-colors ${active ? 'bg-text/9' : 'hover:bg-text/5'}`}>
    <button type="button" onClick={() => open(c.id)} className="block w-full px-3 py-2 text-left"><span className="flex items-center gap-1.5"><span className="truncate">{c.title}</span>{asks && <span role="img" aria-label={t('acWaits')} title={t('acWaits')} className="size-2 shrink-0 rounded-full bg-accent" />}{c.pinned && <Pin size={12} className="shrink-0 text-accent" />}</span>{project && <span className="block truncate text-[0.86rem] text-muted">{project}</span>}</button>
    <span className="absolute inset-y-0 right-1 hidden items-center rounded-ctl bg-solid group-focus-within:flex group-hover:flex">
      <Icon label={t(c.pinned ? 'unpin' : 'pin')} className="size-7!" onClick={async () => { const r = await attempt(api.editConversation(c.id, { pinned: !c.pinned })); if (r) { replace(r); useNexus.setState({ conversations: await api.conversations() }) } }}>{c.pinned ? <PinOff size={14} /> : <Pin size={14} />}</Icon>
      <FileIt c={c} />
      <Icon label={t('rename')} className="size-7!" onClick={() => setName(c.title)}><Pencil size={14} /></Icon>
      <Sure label={t('remove')} onYes={async () => { await attempt(api.deleteConversation(c.id)); useNexus.setState(s => ({ conversations: s.conversations.filter(x => x.id !== c.id) })); if (active) void open(null) }}><Trash2 size={14} /></Sure></span></li>
}
function Usage() {
  const usage = useNexus(s => s.usage), lang = useNexus(s => s.settings.language), t = useT(), known = usage.filter(u => u.window === 'five_hour' || u.window === 'seven_day'); if (!known.length) return null
  return <div className="border-t border-line p-4 text-[0.86rem]"><p className="mb-2 text-muted">{t('usage')}</p>{known.map(u => <div key={u.window} className="mt-1.5" title={`${t('resets')} ${new Date(u.resetsAt).toLocaleString(lang)}`}><div className="flex justify-between"><span>{t(`u.${u.window}` as Key)}</span><span>{Math.round(u.used * 100)} %</span></div><div className="mt-1 h-1 rounded-full bg-text/10"><div className="h-full rounded-full bg-secondary" style={{ width: `${Math.min(100, u.used * 100)}%` }} /></div></div>)}</div>
}
/** Who you are, and the plan your Claude Code runs on. */
function Profile() {
  const t = useT(), { person } = useNexus(s => s.settings), told = useNexus(s => s.status?.find(x => x.id === 'claude-code')?.plan), name = person.name || t('guest')
  const label = told && planName(told)
  return <button type="button" aria-label={[name, label].filter(Boolean).join(', ')} onClick={() => useNexus.setState({ view: 'settings' })} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-ctl p-1.5 text-left transition-colors hover:bg-text/6">
    {person.photo ? <img alt="" src={person.photo} className="size-8 shrink-0 rounded-full object-cover" /> : <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-secondary font-semibold text-on-secondary">{name[0]!.toUpperCase()}</span>}
    <span className="truncate">{name}</span>{label && <span className="shrink-0 rounded-full border border-secondary/50 px-2 text-[0.8rem] leading-5 font-semibold text-secondary">{label}</span>}
  </button>
}
/** The question on the empty page. Each letter comes out of the hole, stretched, and settles. */
function Hello({ text }: { text: string }) {
  let n = 0; const all = text.length
  return <h1 aria-label={text} className="hello title relative px-6 py-2 text-center text-[2.4rem]" data-perch={document.documentElement.classList.contains('wallpapered') ? '5' : undefined}>{text.split(' ').map((w, i) => <span key={i} aria-hidden className="inline-block whitespace-pre">{[...w].map((c, j) => <span key={j} className="letter" style={{ '--i': Math.abs(n++ - all / 2) } as CSSProperties}>{c}</span>)}{' '}</span>)}</h1>
}
export function Workspace() {
  const t = useT(), { hole, sidebar } = useNexus(s => s.settings.theme), flipped = sidebar === 'right', { conversations, categories, messages, active, projects, models, status, summon, history: shown, temporary } = useNexus(), draft = useDraft()
  const [query, setQuery] = useState(''), [found, setFound] = useState<string[] | null>(null), [side, setSide] = useState(() => innerWidth > 1180 && localStorage.side !== '0'), [over, setOver] = useState(false)
  const scroll = useRef<HTMLDivElement>(null), stick = useRef(true), busy = messages.at(-1)?.status === 'streaming'
  useEffect(() => { if (!query.trim()) return setFound(null); const id = setTimeout(() => { api.searchConversations(query.trim()).then(setFound, () => {}) }, 120); return () => clearTimeout(id) }, [query])
  useEffect(() => { stick.current = true }, [active, messages.length])
  useLayoutEffect(() => { const el = scroll.current; if (el && stick.current) el.scrollTop = el.scrollHeight }, [messages])
  const setShown = (history: boolean) => useNexus.setState({ history })
  const toggle = (on: boolean) => { setSide(on); localStorage.side = on ? '1' : '0' }
  const list = found ? conversations.filter(c => found.includes(c.id)) : conversations, title = conversations.find(c => c.id === active)?.title
  return <div className={`relative flex h-full min-w-0 overflow-hidden ${flipped ? 'flex-row-reverse' : ''}`} onDragOver={e => { if (!e.dataTransfer.types.includes('Files')) return; e.preventDefault(); setOver(true) }} onDragLeave={e => { if (e.currentTarget === e.target) setOver(false) }} onDrop={e => { e.preventDefault(); setOver(false); void addFiles([...e.dataTransfer.files], draft.attachments) }}>
    <aside data-wall inert={!shown} className={`history drawer ${flipped ? 'at-right border-l' : 'at-left border-r'} ${shown ? '' : 'shut'} glass flex w-68 shrink-0 flex-col border-line max-[760px]:absolute max-[760px]:inset-y-0 max-[760px]:z-10 max-[760px]:bg-panel!`}>
      <div className="drag flex h-13 shrink-0 items-center gap-3 pr-2 pl-4"><Mark size={26} /><span className="title flex-1 text-[1.1rem] font-medium tracking-[0.12em]">NEXUS</span><Icon label={t('hideHistory')} onClick={() => setShown(false)}><PanelLeft size={17} className={flipped ? '-scale-x-100' : ''} /></Icon></div>
      <div className="space-y-2 px-3 pt-1 pb-3"><Button className="w-full" onClick={() => { void open(null); if (innerWidth <= 760) setShown(false) }}><Plus size={16} />{t('newChat')}</Button>
        <label className="flex items-center gap-2 rounded-ctl px-3 py-1 text-muted focus-within:bg-surface"><Search size={15} /><input aria-label={t('search')} placeholder={t('search')} value={query} onChange={e => setQuery(e.target.value)} className="bare w-full bg-transparent py-1 text-text" /></label><NewCategory /></div>
      <ul className="flex-1 space-y-0.5 overflow-y-auto px-2 pb-3">{categories.length ? [...categories, null].map(g => { const of = list.filter(c => c.categoryId === (g?.id ?? null)); return (g ? !found || of.length > 0 : of.length > 0) && <Group key={g?.id ?? 'none'} category={g} list={of}>{of.map((c, i) => <Item key={c.id} c={c} i={i} />)}</Group> }) : list.map((c, i) => <Item key={c.id} c={c} i={i} />)}{!list.length && <li className="px-3 py-2 text-muted">{t(found ? 'noMatch' : 'noChats')}</li>}</ul><Usage /><div className="flex items-center gap-1 border-t border-line p-2"><Profile /><Gear align={flipped ? 'end' : 'start'} /></div></aside>
    <div className="flex min-w-0 flex-1 flex-col">
      <header className={`drag ${(flipped ? shown : side) ? '' : 'chrome'} relative z-1 flex h-13 shrink-0 items-center gap-3 px-3`}>{!shown && <span className="pop-in flex"><Icon label={t('showHistory')} onClick={() => setShown(true)}><PanelLeft size={17} className={flipped ? '-scale-x-100' : ''} /></Icon><Gear /></span>}<div className="flex min-w-0 flex-1">{title && <span key={active} className="arrive frame truncate px-3 py-0.5 font-medium">{title}</span>}{temporary && <span className="arrive frame flex items-center gap-2 px-3 py-0.5 text-muted"><Ghost size={15} />{t('temporary')}</span>}</div>
        {!active && <Icon label={t(temporary ? 'temporaryOff' : 'temporaryOn')} aria-pressed={temporary} className={temporary ? 'text-accent' : ''} onClick={() => useNexus.setState({ temporary: !temporary })}><Ghost size={17} /></Icon>}
        {!side && <Icon label={t('showPanel')} onClick={() => toggle(true)}><PanelRight size={17} /></Icon>}</header>
      {active ? <div ref={scroll} onScroll={e => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60 }} className="flex-1 overflow-y-auto"><div className="mx-auto max-w-(--chat-width) space-y-8 px-4 pt-4 pb-28">{messages.map((m, i) => <MessageView key={m.id} m={m} last={i === messages.length - 1} />)}</div></div>
        : <div className="relative flex min-h-0 flex-1 flex-col items-center justify-end pb-18">{(hole || summon) && <Hole stir={draft.text.length} className="absolute inset-x-0 -top-13 h-[calc(100%+3.25rem)] w-full" />}<Hello text={t('hello')} />{temporary && <p className="relative mt-2 max-w-[52ch] px-6 text-center text-muted">{t('temporaryNote')}</p>}{status && !models.length && <p className="relative mt-3 px-6 text-center text-muted">{t('e.no-model')} <button type="button" className="text-glow underline underline-offset-4" onClick={() => useNexus.setState({ view: 'claude' })}>{t('claude')}</button></p>}</div>}
      <AccessCard />
      <Composer busy={busy} /></div>
    <Panel open={side} flipped={flipped} onClose={() => toggle(false)} />
    {over && <div className="pointer-events-none absolute inset-3 z-20 rounded-card border-2 border-accent bg-accent/8" />}
  </div>
}
