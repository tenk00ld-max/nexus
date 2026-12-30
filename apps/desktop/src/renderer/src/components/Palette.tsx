import { CornerDownLeft, MessageSquare, Search, Slash } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { COMMANDS } from '../commands.ts'
import { useT } from '../i18n.ts'
import { api, open, setDraft, useNexus, type View } from '../store.ts'

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
/** Ctrl+K: every conversation, page and command, a few letters away. */
export function Palette() {
  const shown = useNexus(s => !!s.palette); return shown ? <Open /> : null
}
function Open() {
  const t = useT(), { conversations, settings } = useNexus(), fr = settings.language === 'fr', [q, setQ] = useState(''), [on, setOn] = useState(0), [deep, setDeep] = useState<string[]>([]), list = useRef<HTMLUListElement>(null), box = useRef<HTMLDialogElement>(null), close = () => useNexus.setState({ palette: false })
  useLayoutEffect(() => { const d = box.current!; d.showModal(); return () => d.close() }, []) // closing it gives the keyboard back to where it was
  useEffect(() => { setDeep([]); if (q.trim().length < 3) return; const id = setTimeout(() => { api.searchConversations(q.trim()).then(setDeep, () => {}) }, 140); return () => clearTimeout(id) }, [q])
  const items = useMemo(() => {
    const k = plain(q.trim()), fits = (s: string) => !k || k.split(/\s+/).every(w => plain(s).includes(w)), out: { key: string; name: string; note: string; icon: ReactNode; go: () => void }[] = []
    const chats = conversations.filter(c => fits(c.title)), inside = conversations.filter(c => deep.includes(c.id) && !chats.includes(c))
    for (const c of [...chats.slice(0, k ? 12 : 6), ...inside.slice(0, 8)]) out.push({ key: c.id, name: c.title, note: inside.includes(c) ? t('inMessages') : new Date(c.updatedAt).toLocaleDateString(settings.language), icon: <MessageSquare size={16} />, go: () => void open(c.id) })
    for (const v of ['workspace', 'agents', 'projects', 'claude', 'integrations', 'link', 'settings'] as View[]) if (fits(t(v as 'agents'))) out.push({ key: v, name: t(v as 'agents'), note: t('page'), icon: <CornerDownLeft size={16} />, go: () => useNexus.setState({ view: v }) })
    for (const c of COMMANDS) if (c.tool !== 'palette' && fits(`/${c.name} ${c.what[fr ? 1 : 0]}`)) out.push({ key: `/${c.name}`, name: `/${c.name}`, note: c.what[fr ? 1 : 0], icon: <Slash size={16} />, go: () => { useNexus.setState({ view: 'workspace' }); setDraft({ text: `/${c.name}`, original: null }); setTimeout(() => dispatchEvent(new Event('nexus:type')), 60) } })
    return out
  }, [q, conversations, deep, settings.language]) // eslint-disable-line
  useEffect(() => setOn(0), [q]); useEffect(() => { list.current?.children[on]?.scrollIntoView({ block: 'nearest' }) }, [on])
  const go = (i: number) => { const x = items[i]; if (x) { close(); x.go() } }
  return <dialog ref={box} aria-label={t('palette')} onCancel={e => { e.preventDefault(); close() }} onPointerDown={e => { if (e.target === e.currentTarget) close() }} className="palette w-full max-w-xl p-0">
    <div className="flex max-h-[60vh] flex-col">
      <label className="flex items-center gap-3 border-b border-line px-4"><Search size={18} className="text-muted" /><input autoFocus role="combobox" aria-expanded aria-controls="palette" aria-activedescendant={items.length ? `go-${on}` : undefined} aria-label={t('palette')} placeholder={t('paletteHint')} value={q} onChange={e => setQ(e.target.value)} className="bare w-full bg-transparent py-3.5 text-[1.05rem]"
        onKeyDown={e => { const m = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (m) { e.preventDefault(); setOn((on + m + items.length) % Math.max(1, items.length)) } else if (e.key === 'Enter') { e.preventDefault(); go(on) } }} /></label>
      <ul id="palette" ref={list} role="listbox" className="overflow-y-auto p-1.5">{items.map((x, i) => <li key={x.key} id={`go-${i}`} role="option" aria-selected={i === on} onPointerMove={() => setOn(i)} onClick={() => go(i)} className={`flex cursor-pointer items-center gap-3 rounded-ctl px-3 py-2 ${i === on ? 'bg-accent/16' : ''}`}><span className="shrink-0 text-muted">{x.icon}</span><span className="max-w-[60%] shrink-0 truncate">{x.name}</span><span className="min-w-0 flex-1 truncate text-right text-[0.88rem] text-muted">{x.note}</span></li>)}{!items.length && <li className="px-3 py-3 text-muted">{t('nothingFound')}</li>}</ul>
    </div></dialog>
}
