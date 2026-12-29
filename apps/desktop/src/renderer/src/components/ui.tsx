import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { MARK, MARK_VIEWBOX, mountBlackHole } from '@nexus/blackhole'
import { useT } from '../i18n.ts'
import { useNexus } from '../store.ts'

const KIND = { main: 'bg-accent text-on-accent font-semibold hover:bg-glow', soft: 'bg-surface border border-line hover:border-muted/50', quiet: 'text-muted hover:text-text hover:bg-text/7' }
export const Button = ({ kind = 'soft', className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: keyof typeof KIND }) =>
  <button type="button" {...p} className={`inline-flex items-center justify-center gap-2 rounded-ctl px-3 py-1.5 text-[0.93rem] transition-colors ${KIND[kind]} ${className}`} />
export const Icon = ({ label, className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) =>
  <button type="button" aria-label={label} title={label} {...p} className={`grid size-8 shrink-0 place-items-center rounded-ctl text-muted transition-colors hover:bg-text/7 hover:text-text ${className}`} />

/** Asks once more, in place, before something is lost. */
export function Sure({ label, children, onYes }: { label: string; children: ReactNode; onYes: () => void }) {
  const [ask, setAsk] = useState(false), t = useT()
  useEffect(() => { if (!ask) return; const id = setTimeout(() => setAsk(false), 4000); return () => clearTimeout(id) }, [ask])
  return ask ? <button type="button" autoFocus onClick={e => { e.stopPropagation(); onYes() }} className="rounded-ctl bg-accent px-2.5 py-1 text-[0.86rem] font-semibold whitespace-nowrap text-on-accent">{t('sure')}</button>
    : <Icon label={label} onClick={e => { e.stopPropagation(); setAsk(true) }}>{children}</Icon>
}
export const Switch = ({ on, onChange, label, hint }: { on: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) =>
  <label className="flex cursor-pointer items-center justify-between gap-6 py-2"><span>{label}{hint && <span className="block max-w-[60ch] text-[0.9rem] text-muted">{hint}</span>}</span>
    <input type="checkbox" role="switch" checked={on} onChange={e => onChange(e.target.checked)} className="peer sr-only" />
    <span aria-hidden className="relative h-6 w-11 shrink-0 rounded-full bg-text/15 transition-colors peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-glow after:absolute after:top-1 after:left-1 after:size-4 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-5" /></label>
export function Choice<T extends string>({ value, options, onChange, label }: { value: T; options: readonly { id: T; name: string }[]; onChange: (v: T) => void; label: string }) {
  return <div role="radiogroup" aria-label={label} className="flex w-fit flex-wrap gap-1 rounded-ctl bg-surface p-1">{options.map(o =>
    <button key={o.id} type="button" role="radio" aria-checked={o.id === value} onClick={() => onChange(o.id)} className={`rounded-[calc(var(--radius)*0.5)] px-3 py-1 text-[0.9rem] transition-colors ${o.id === value ? 'bg-text/12 text-text' : 'text-muted hover:text-text'}`}>{o.name}</button>)}</div>
}
export const Select = ({ value, options, onChange, label }: { value: string; options: { id: string; name: string }[]; onChange: (v: string) => void; label: string }) =>
  <select aria-label={label} value={value} onChange={e => onChange(e.target.value)} className="field">{options.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
export const Row = ({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) =>
  <div className="grid items-center gap-x-8 gap-y-1.5 py-2.5 min-[900px]:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]"><div>{label}{hint && <span className="block text-[0.9rem] text-muted">{hint}</span>}</div><div className="min-w-0">{children}</div></div>
export const Section = ({ title, hint, children, action }: { title: string; hint?: string; children: ReactNode; action?: ReactNode }) =>
  <section className="border-t border-line py-7 first:border-0 first:pt-2"><div className="mb-3 flex items-start justify-between gap-4"><div><h2 className="text-[1.13rem] font-semibold">{title}</h2>{hint && <p className="max-w-[65ch] text-muted">{hint}</p>}</div>{action}</div>{children}</section>
export const Page = ({ title, intro, action, children }: { title: string; intro?: string; action?: ReactNode; children: ReactNode }) =>
  <div className="h-full overflow-y-auto"><div className="mx-auto max-w-[62rem] px-4 pt-14 pb-20 min-[900px]:px-8"><div className="frame px-5 py-8 min-[900px]:px-9"><header className="mb-8 flex flex-wrap items-end justify-between gap-4"><div><h1 className="title text-[2.1rem]">{title}</h1>{intro && <p className="mt-2 max-w-[62ch] text-muted">{intro}</p>}</div>{action}</header>{children}</div></div></div>

export const Mark = ({ size = 28, thinking = false }: { size?: number; thinking?: boolean }) =>
  <svg viewBox={MARK_VIEWBOX} width={size} height={size} aria-hidden className={`mark shrink-0 ${thinking ? 'thinking' : ''}`}><path className="ring" fill="var(--accent)" fillRule="evenodd" d={MARK.ring} /><path fill="var(--glow)" stroke="var(--panel)" strokeWidth="1.6" paintOrder="stroke" d={MARK.disk} /></svg>
export function Hole({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null), { colors, animations } = useNexus(s => s.settings.theme)
  useEffect(() => { const h = mountBlackHole(ref.current!, { accent: colors.accent, glow: colors.glow, animate: animations, zoom: 0.92, maxPixels: 420_000 }); return () => h.destroy() }, [colors.accent, colors.glow, animations])
  return <canvas ref={ref} aria-hidden className={className} />
}
export const readImage = (f: File, side: number, quality = 0.86) => new Promise<string>((ok, no) => {
  const url = URL.createObjectURL(f), i = new Image()
  i.onload = () => { const k = Math.min(1, side / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = Math.round(i.width * k); c.height = Math.round(i.height * k); c.getContext('2d')!.drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(url); ok(c.toDataURL('image/webp', quality)) }
  i.onerror = () => { URL.revokeObjectURL(url); no(new Error('unreadable-file')) }; i.src = url
})
export const PickImage = ({ onPick, children }: { onPick: (f: File) => void; children: ReactNode }) =>
  <label className="inline-flex cursor-pointer items-center gap-2 rounded-ctl border border-line bg-surface px-3 py-1.5 text-[0.93rem] transition-colors focus-within:outline-2 focus-within:outline-glow hover:border-muted/50">{children}<input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={e => { const f = e.target.files?.[0]; if (f) onPick(f); e.target.value = '' }} /></label>
