import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { Mark } from './ui.tsx'

/** A pane that opens from a button and folds back into it. It lives on the body, so no other pane can cut it. */
export function Pop({ open, anchor, onClose, align = 'start', wide = 0, tall = 460, stays, className = '', children }: { open: boolean; anchor: RefObject<HTMLElement | null>; onClose: () => void; align?: 'start' | 'end'; /** Smallest width, pixels. */ wide?: number; tall?: number; /** Stays when the window loses focus: picking a colour on the screen does that. */ stays?: boolean; className?: string; children: ReactNode }) {
  const [here, setHere] = useState(open), [at, setAt] = useState<CSSProperties & { up?: boolean }>({}), ref = useRef<HTMLDivElement>(null)
  useEffect(() => { if (open) { setHere(true); return } const id = setTimeout(() => setHere(false), 150); return () => clearTimeout(id) }, [open])
  useLayoutEffect(() => {
    if (!open || !here) return
    const place = () => {
      const a = anchor.current?.getBoundingClientRect(), h = ref.current?.scrollHeight ?? 0; if (!a) return
      const below = innerHeight - a.bottom - 14, above = a.top - 14, up = below < Math.min(h, 320) && above > below, width = Math.max(a.width, wide)
      setAt({ up, minWidth: width, maxHeight: Math.min(tall, up ? above : below), ...(up ? { bottom: innerHeight - a.top + 6 } : { top: a.bottom + 6 }), ...(align === 'end' || a.left + width > innerWidth - 8 ? { right: Math.max(8, innerWidth - a.right) } : { left: Math.max(8, a.left) }) })
    }
    place(); addEventListener('resize', place); return () => removeEventListener('resize', place)
  }, [open, here]) // eslint-disable-line
  useEffect(() => {
    if (!open) return
    const out = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node) && !anchor.current?.contains(e.target as Node)) onClose() }
    const slid = (e: Event) => { if (!ref.current?.contains(e.target as Node) && (e.target as Node).contains(anchor.current)) onClose() } // the page moved under it
    addEventListener('pointerdown', out, true); addEventListener('scroll', slid, true); if (!stays) addEventListener('blur', onClose)
    return () => { removeEventListener('pointerdown', out, true); removeEventListener('scroll', slid, true); removeEventListener('blur', onClose) }
  }, [open, onClose]) // eslint-disable-line
  if (!open && !here) return null
  const { up, ...style } = at
  return createPortal(<div ref={ref} style={{ ...style, transformOrigin: `${style.right !== undefined ? 'right' : 'left'} ${up ? 'bottom' : 'top'}` }} data-up={up || undefined} className={`pop ${open ? '' : 'out'} ${className}`}>{children}</div>, document.body)
}

export interface Option { id: string; name: string; note?: string }
/** The app's own drop-down list, with the keys of a real one: arrows, Home, End, letters, Enter, Escape. */
export function Select({ value, options, onChange, label, className = 'field', disabled, align }: { value: string; options: Option[]; onChange: (v: string) => void; label: string; className?: string; disabled?: boolean; align?: 'start' | 'end' }) {
  const [open, setOpen] = useState(false), [on, setOn] = useState(0), button = useRef<HTMLButtonElement>(null), list = useRef<HTMLUListElement>(null), id = useId(), typed = useRef({ text: '', at: 0 })
  const current = options.findIndex(o => o.id === value), show = () => { setOn(Math.max(0, current)); setOpen(true) }, close = useRef(() => setOpen(false)).current
  const choose = (i: number) => { const o = options[i]; setOpen(false); button.current?.focus(); if (o && o.id !== value) onChange(o.id) }
  useEffect(() => { if (open) list.current?.children[on]?.scrollIntoView({ block: 'nearest' }) }, [on, open])
  const key = (e: KeyboardEvent) => {
    const move = { ArrowDown: on + 1, ArrowUp: on - 1, Home: 0, End: options.length - 1 }[e.key]
    if (move !== undefined) { e.preventDefault(); if (open) setOn(Math.max(0, Math.min(options.length - 1, move))); else show() }
    else if (open && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); choose(on) }
    else if (open && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false) }
    else if (e.key === 'Tab') setOpen(false)
    else if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey) {
      const k = typed.current, now = Date.now(); k.text = now - k.at > 700 ? e.key : k.text + e.key; k.at = now
      const i = options.findIndex(o => o.name.toLowerCase().startsWith(k.text.toLowerCase())); if (i >= 0) { if (!open) setOpen(true); setOn(i) }
    }
  }
  return <><button ref={button} type="button" role="combobox" aria-label={label} aria-expanded={open} aria-haspopup="listbox" aria-controls={open ? id : undefined} aria-activedescendant={open ? `${id}-${on}` : undefined} disabled={disabled} onClick={() => open ? setOpen(false) : show()} onKeyDown={key} className={`select ${className}`}>
    <span className="truncate">{options[current]?.name ?? ''}</span><svg viewBox="0 0 12 12" aria-hidden className="chevron"><path d="M2.5 4.5 6 8l3.5-3.5" /></svg></button>
    <Pop open={open} anchor={button} onClose={close} align={align}><ul ref={list} role="listbox" id={id} aria-label={label} className="options">{options.map((o, i) =>
      <li key={o.id} id={`${id}-${i}`} role="option" aria-selected={i === current} data-on={i === on || undefined} style={{ '--i': Math.min(i, 9) } as CSSProperties} onPointerMove={() => { if (i !== on) setOn(i) }} onPointerDown={e => e.preventDefault()} onClick={() => choose(i)}>
        <span className="here">{i === current && <Mark size={18} />}</span><span className="min-w-0 flex-1"><span className="block truncate">{o.name}</span>{o.note && <span className="block text-[0.84rem] text-muted">{o.note}</span>}</span></li>)}</ul></Pop></>
}
