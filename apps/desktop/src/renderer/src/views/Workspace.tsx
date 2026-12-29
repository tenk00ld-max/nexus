import { PanelLeft, PanelRight, Pencil, Pin, PinOff, Plus, Search, Trash2 } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Conversation } from '../../../shared/api.ts'
import { addFiles, Composer } from '../components/Composer.tsx'
import { MessageView } from '../components/MessageView.tsx'
import { Panel } from '../components/Panel.tsx'
import { Button, Hole, Icon, Sure } from '../components/ui.tsx'
import { useT, type Key } from '../i18n.ts'
import { api, attempt, open, useDraft, useNexus } from '../store.ts'

const replace = (c: Conversation) => useNexus.setState(s => ({ conversations: s.conversations.map(x => x.id === c.id ? c : x) }))
function Item({ c }: { c: Conversation }) {
  const t = useT(), active = useNexus(s => s.active === c.id), project = useNexus(s => s.projects.find(p => p.id === c.projectId)?.name), [name, setName] = useState<string | null>(null)
  const rename = async () => { if (name?.trim() && name !== c.title) { const r = await attempt(api.editConversation(c.id, { title: name })); if (r) replace(r) } setName(null) }
  if (name !== null) return <li><input autoFocus aria-label={t('rename')} value={name} onChange={e => setName(e.target.value)} onBlur={rename} onKeyDown={e => { if (e.key === 'Enter') void rename(); if (e.key === 'Escape') setName(null) }} className="field" /></li>
  return <li className={`group relative rounded-ctl transition-colors ${active ? 'bg-text/9' : 'hover:bg-text/5'}`}>
    <button type="button" onClick={() => open(c.id)} className="block w-full px-3 py-2 text-left"><span className="flex items-center gap-1.5"><span className="truncate">{c.title}</span>{c.pinned && <Pin size={12} className="shrink-0 text-accent" />}</span>{project && <span className="block truncate text-[0.86rem] text-muted">{project}</span>}</button>
    <span className="absolute inset-y-0 right-1 hidden items-center rounded-ctl bg-solid group-focus-within:flex group-hover:flex">
      <Icon label={t(c.pinned ? 'unpin' : 'pin')} className="size-7!" onClick={async () => { const r = await attempt(api.editConversation(c.id, { pinned: !c.pinned })); if (r) { replace(r); useNexus.setState({ conversations: await api.conversations() }) } }}>{c.pinned ? <PinOff size={14} /> : <Pin size={14} />}</Icon>
      <Icon label={t('rename')} className="size-7!" onClick={() => setName(c.title)}><Pencil size={14} /></Icon>
      <Sure label={t('remove')} onYes={async () => { await attempt(api.deleteConversation(c.id)); useNexus.setState(s => ({ conversations: s.conversations.filter(x => x.id !== c.id) })); if (active) void open(null) }}><Trash2 size={14} /></Sure></span></li>
}
function Usage() {
  const usage = useNexus(s => s.usage), lang = useNexus(s => s.settings.language), t = useT(), known = usage.filter(u => u.window === 'five_hour' || u.window === 'seven_day'); if (!known.length) return null
  return <div className="border-t border-line p-4 text-[0.86rem]"><p className="mb-2 text-muted">{t('usage')}</p>{known.map(u => <div key={u.window} className="mt-1.5" title={`${t('resets')} ${new Date(u.resetsAt).toLocaleString(lang)}`}><div className="flex justify-between"><span>{t(`u.${u.window}` as Key)}</span><span>{Math.round(u.used * 100)} %</span></div><div className="mt-1 h-1 rounded-full bg-text/10"><div className="h-full rounded-full bg-secondary" style={{ width: `${Math.min(100, u.used * 100)}%` }} /></div></div>)}</div>
}
export function Workspace() {
  const t = useT(), hole = useNexus(s => s.settings.theme.hole), { conversations, messages, active, projects, projectId, models, status } = useNexus(), draft = useDraft()
  const [query, setQuery] = useState(''), [found, setFound] = useState<string[] | null>(null), [shown, setShown] = useState(() => innerWidth > 900), [side, setSide] = useState(() => innerWidth > 1180 && localStorage.side !== '0'), [over, setOver] = useState(false)
  const scroll = useRef<HTMLDivElement>(null), stick = useRef(true), busy = messages.at(-1)?.status === 'streaming'
  useEffect(() => { if (!query.trim()) return setFound(null); const id = setTimeout(() => { api.searchConversations(query.trim()).then(setFound, () => {}) }, 120); return () => clearTimeout(id) }, [query])
  useEffect(() => { stick.current = true }, [active, messages.length])
  useLayoutEffect(() => { const el = scroll.current; if (el && stick.current) el.scrollTop = el.scrollHeight }, [messages])
  const toggle = (on: boolean) => { setSide(on); localStorage.side = on ? '1' : '0' }
  const list = found ? conversations.filter(c => found.includes(c.id)) : conversations, title = conversations.find(c => c.id === active)?.title
  return <div className="relative flex h-full min-w-0" onDragOver={e => { e.preventDefault(); setOver(true) }} onDragLeave={e => { if (e.currentTarget === e.target) setOver(false) }} onDrop={e => { e.preventDefault(); setOver(false); void addFiles([...e.dataTransfer.files], draft.attachments) }}>
    {shown && <aside className="glass flex w-68 shrink-0 flex-col border-r border-line max-[760px]:absolute max-[760px]:inset-y-0 max-[760px]:z-10 max-[760px]:bg-panel!">
      <div className="space-y-2 p-3"><Button className="w-full" onClick={() => { void open(null); if (innerWidth <= 760) setShown(false) }}><Plus size={16} />{t('newChat')}</Button>
        <label className="flex items-center gap-2 rounded-ctl px-3 py-1 text-muted focus-within:bg-surface"><Search size={15} /><input aria-label={t('search')} placeholder={t('search')} value={query} onChange={e => setQuery(e.target.value)} className="bare w-full bg-transparent py-1 text-text" /></label></div>
      <ul className="flex-1 space-y-0.5 overflow-y-auto px-2 pb-3">{list.map(c => <Item key={c.id} c={c} />)}{!list.length && <li className="px-3 py-2 text-muted">{t(found ? 'noMatch' : 'noChats')}</li>}</ul><Usage /></aside>}
    <div className="flex min-w-0 flex-1 flex-col">
      <header className={`drag ${side ? '' : 'chrome'} relative z-1 flex h-13 shrink-0 items-center gap-3 px-3`}><Icon label={t(shown ? 'hideHistory' : 'showHistory')} aria-expanded={shown} onClick={() => setShown(!shown)}><PanelLeft size={17} /></Icon><div className="flex min-w-0 flex-1">{title && <span className="frame truncate px-3 py-0.5 font-medium">{title}</span>}</div>
        {projects.length > 0 && <select aria-label={t('project')} value={projectId ?? ''} disabled={busy} onChange={async e => { const p = e.target.value || null; if (active) { const r = await attempt(api.editConversation(active, { projectId: p })); if (!r) return; replace(r) } useNexus.setState({ projectId: p }) }} className="bare max-w-48 rounded-ctl bg-transparent px-2 py-1.5 text-[0.9rem] text-muted hover:text-text"><option value="">{t('noProject')}</option>{projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}{!side && <Icon label={t('showPanel')} onClick={() => toggle(true)}><PanelRight size={17} /></Icon>}</header>
      {active ? <div ref={scroll} onScroll={e => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60 }} className="flex-1 overflow-y-auto"><div className="mx-auto max-w-(--chat-width) space-y-8 px-4 pt-4 pb-28">{messages.map((m, i) => <MessageView key={m.id} m={m} last={i === messages.length - 1} />)}</div></div>
        : <div className="relative flex min-h-0 flex-1 flex-col items-center justify-end overflow-hidden pb-8">{hole && <Hole className="absolute inset-x-0 -top-13 h-[calc(100%+3.25rem)] w-full" />}<h1 className="hello title relative px-6 py-2 text-center text-[2.4rem]">{t('hello')}</h1>{status && !models.length && <p className="relative mt-3 px-6 text-center text-muted">{t('e.no-model')} <button type="button" className="text-glow underline underline-offset-4" onClick={() => useNexus.setState({ view: 'integrations' })}>{t('integrations')}</button></p>}</div>}
      <Composer busy={busy} /></div>
    {side && <Panel onClose={() => toggle(false)} />}
    {over && <div className="pointer-events-none absolute inset-3 z-20 rounded-card border-2 border-accent bg-accent/8" />}
  </div>
}
