import { ChevronDown, FolderPlus, Pencil, Tag, Trash2 } from 'lucide-react'
import { useCallback, useRef, useState, type ReactNode } from 'react'
import type { Category, Conversation } from '../../../shared/api.ts'
import { useT } from '../i18n.ts'
import { api, attempt, useNexus } from '../store.ts'
import { Pop } from './Pop.tsx'
import { Icon, Sure } from './ui.tsx'

const COLORS = ['#ff7628', '#ff5c9d', '#a34dff', '#4d8dff', '#2fd3c6', '#63d65a', '#ffd23f', '#ff5252']
/** What a conversation carries while it is dragged onto a subject. */
export const DRAGGED = 'application/x-nexus-chat'

export async function file(id: string, categoryId: string | null) {
  const c = await attempt(api.editConversation(id, { categoryId }))
  if (c) useNexus.setState(s => ({ conversations: s.conversations.map(x => x.id === id ? c : x) }))
}

/** The name and colour of a subject, new or not. */
function Form({ from, done }: { from?: Category; done: (c: Category | null) => void }) {
  const t = useT(), count = useNexus(s => s.categories.length), [name, setName] = useState(from?.name ?? ''), [color, setColor] = useState(from?.color ?? COLORS[count % COLORS.length]!)
  const save = async () => {
    if (!name.trim()) return done(null)
    const c = await attempt(api.saveCategory({ id: from?.id, name, color })); if (!c) return
    useNexus.setState(s => ({ categories: from ? s.categories.map(x => x.id === c.id ? c : x) : [...s.categories, c] })); done(c)
  }
  return <form className="space-y-2 rounded-ctl border border-line bg-surface p-2" onSubmit={e => { e.preventDefault(); void save() }} onKeyDown={e => { if (e.key === 'Escape') done(null) }}>
    <input autoFocus aria-label={t('categoryName')} placeholder={t('categoryName')} maxLength={40} value={name} onChange={e => setName(e.target.value)} className="field" />
    <div className="flex items-center gap-1.5">{COLORS.map(c => <button key={c} type="button" aria-label={c} aria-pressed={c === color} onClick={() => setColor(c)} style={{ background: c }} className={`size-4 rounded-full transition-transform ${c === color ? 'scale-125 ring-2 ring-text' : 'hover:scale-115'}`} />)}<button type="submit" className="ml-auto rounded-ctl bg-accent px-2.5 py-0.5 text-[0.86rem] font-semibold text-on-accent">OK</button></div>
  </form>
}

export function NewCategory() {
  const t = useT(), [open, setOpen] = useState(false)
  return open ? <Form done={() => setOpen(false)} /> : <button type="button" onClick={() => setOpen(true)} className="flex items-center gap-2 rounded-ctl px-3 py-1 text-[0.9rem] text-muted transition-colors hover:text-text"><FolderPlus size={15} />{t('newCategory')}</button>
}

/** A subject and its conversations. Drop one on it to file it there; click the title to fold it. */
export function Group({ category, list, children }: { category: Category | null; list: Conversation[]; children: ReactNode }) {
  const t = useT(), key = `fold.${category?.id ?? 'none'}`, [folded, setFolded] = useState(() => localStorage[key] === '1'), [edit, setEdit] = useState(false), [over, setOver] = useState(false)
  if (edit && category) return <li><Form from={category} done={() => setEdit(false)} /></li>
  return <li className={`rounded-ctl border transition-colors ${over ? 'border-accent bg-accent/10' : 'border-transparent'}`}
    onDragOver={e => { if (e.dataTransfer.types.includes(DRAGGED)) { e.preventDefault(); setOver(true) } }} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false) }}
    onDrop={e => { const id = e.dataTransfer.getData(DRAGGED); setOver(false); if (id) { e.preventDefault(); e.stopPropagation(); void file(id, category?.id ?? null) } }}>
    <div className="group relative flex items-center">
      <button type="button" aria-expanded={!folded} onClick={() => { localStorage[key] = folded ? '0' : '1'; setFolded(!folded) }} className="flex min-w-0 flex-1 items-center gap-2 px-3 py-1.5 text-left text-[0.86rem] font-semibold">
        <ChevronDown size={13} className={`shrink-0 text-muted transition-transform ${folded ? '-rotate-90' : ''}`} /><span className="size-2.5 shrink-0 rounded-full" style={{ background: category?.color ?? 'var(--color-muted)' }} /><span className="truncate">{category?.name ?? t('noCategory')}</span><span className="font-normal text-muted">{list.length}</span>
      </button>
      {category && <span className="absolute inset-y-0 right-1 hidden items-center rounded-ctl bg-solid group-focus-within:flex group-hover:flex">
        <Icon label={t('rename')} className="size-7!" onClick={() => setEdit(true)}><Pencil size={13} /></Icon>
        <Sure label={t('removeCategory')} onYes={async () => { await attempt(api.deleteCategory(category.id)); useNexus.setState({ categories: await api.categories(), conversations: await api.conversations() }) }}><Trash2 size={13} /></Sure></span>}
    </div>
    {!folded && <ul className="space-y-0.5 pl-2">{children}</ul>}
  </li>
}

/** The small button on a conversation: which subject it belongs to. */
export function FileIt({ c }: { c: Conversation }) {
  const t = useT(), categories = useNexus(s => s.categories), [open, setOpen] = useState(false), at = useRef<HTMLSpanElement>(null), close = useCallback(() => setOpen(false), [])
  return <span ref={at}><Icon label={t('sortInto')} className="size-7!" onClick={() => setOpen(!open)}><Tag size={14} /></Icon>
    <Pop open={open} anchor={at} onClose={close} align="end" wide={180} className="p-1">
      {categories.length === 0 ? <Form done={async made => { close(); if (made) await file(c.id, made.id) }} />
        : [...categories, null].map(x => <button key={x?.id ?? 'none'} type="button" aria-pressed={(x?.id ?? null) === c.categoryId} onClick={() => { close(); void file(c.id, x?.id ?? null) }} className={`flex w-full items-center gap-2 rounded-ctl px-2.5 py-1.5 text-left hover:bg-text/7 ${(x?.id ?? null) === c.categoryId ? 'bg-text/9' : ''}`}><span className="size-2.5 rounded-full" style={{ background: x?.color ?? 'var(--color-muted)' }} />{x?.name ?? t('noCategory')}</button>)}
    </Pop></span>
}
