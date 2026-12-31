import { Asterisk, Bot, Brain, CalendarHeart, FolderKanban, Gem, Link2, MessagesSquare, Plug, Settings2, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useT } from '../i18n.ts'
import { useNexus, type View } from '../store.ts'
import { Icon } from './ui.tsx'
import { Pop } from './Pop.tsx'

const PLACES: { id: View; icon: LucideIcon; later?: boolean }[] = [{ id: 'workspace', icon: MessagesSquare }, { id: 'projects', icon: FolderKanban }, { id: 'agents', icon: Bot }, { id: 'claude', icon: Asterisk }, { id: 'integrations', icon: Plug }, { id: 'link', icon: Link2 }, { id: 'month', icon: CalendarHeart }, { id: 'settings', icon: Settings2 }, { id: 'brain', icon: Brain, later: true }, { id: 'emerald', icon: Gem, later: true }]

/** Every page of NEXUS except the conversations, folded into one gear. */
export function Gear({ align }: { align?: 'start' | 'end' }) {
  const t = useT(), view = useNexus(s => s.view), [open, setOpen] = useState(false), ref = useRef<HTMLSpanElement>(null), close = useRef(() => setOpen(false)).current
  useEffect(() => { if (!open) return; const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); ref.current?.querySelector('button')?.focus() } }; addEventListener('keydown', key); return () => removeEventListener('keydown', key) }, [open])
  return <span ref={ref} className="shrink-0"><Icon label={t('menu')} aria-haspopup="true" aria-expanded={open} onClick={() => setOpen(!open)} className={open ? 'bg-text/9 text-accent' : ''}><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden className={`gear ${open ? 'turned' : ''}`} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"><path d={TEETH} /><circle cx="12" cy="12" r="3.2" /></svg></Icon>
    <Pop open={open} anchor={ref} onClose={close} align={align} wide={232}><nav aria-label="NEXUS" className="p-1.5"><ul>{PLACES.map(({ id, icon: I, later }, i) => <li key={id} style={{ '--i': i } as CSSProperties} className={`fan ${id === 'brain' ? 'mt-1.5 border-t border-line pt-1.5' : ''}`}><button type="button" aria-label={t(id)} aria-current={view === id ? 'page' : undefined} onClick={() => { setOpen(false); useNexus.setState({ view: id }) }} className={`flex h-9 w-full items-center gap-3 rounded-ctl px-2.5 text-left transition-colors ${view === id ? 'bg-text/9' : 'hover:bg-text/7'} ${later ? 'text-muted' : ''}`}><I size={17} strokeWidth={1.7} className={`shrink-0 ${view === id ? 'text-accent' : 'text-muted'}`} />{t(id)}{later && <span className="ml-auto text-[0.84rem]">{t('later')}</span>}</button></li>)}</ul></nav></Pop></span>
}
/** Eight teeth, drawn once. */
const TEETH = Array.from({ length: 8 }, (_, i) => { const at = (r: number, a: number) => `${(12 + r * Math.cos(a)).toFixed(2)} ${(12 + r * Math.sin(a)).toFixed(2)}`, a = i * Math.PI / 4; return `${i ? 'L' : 'M'}${at(7.3, a - 0.26)}L${at(9.8, a - 0.17)}L${at(9.8, a + 0.17)}L${at(7.3, a + 0.26)}` }).join('') + 'Z'
