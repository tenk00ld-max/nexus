import { CLAUDE_MODELS, effortFor, effortsOf, EFFORTS, type Model } from '@nexus/core'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useT, type Key } from '../i18n.ts'
import { save, useNexus } from '../store.ts'
import { Pop } from './Pop.tsx'
import { Mark } from './ui.tsx'

const title = (f: string) => `Claude ${f[0]!.toUpperCase()}${f.slice(1)}`
/** Which Claude, which version of it, and how hard it thinks. The newest version of each comes first. */
export function ModelMenu({ routed }: { routed?: string }) {
  const t = useT(), { models, pickedModel, settings: { router, effort } } = useNexus(), [open, setOpen] = useState(false), [shown, setShown] = useState<Record<string, string>>({}), at = useRef<HTMLSpanElement>(null), box = useRef<HTMLDivElement>(null), close = useCallback(() => setOpen(false), [])
  const free = models.filter(m => !router.blocked.includes(m.id)), picked = free.find(m => m.id === pickedModel), local = free.filter(m => !m.family)
  const families = [...new Set(CLAUDE_MODELS.map(m => m.family!))].map(f => ({ f, all: free.filter(m => m.family === f) })).filter(x => x.all.length)
  const use = (id: string | null) => useNexus.setState({ pickedModel: id }), real = picked && effort !== 'auto' ? effortFor(picked, effort) : effort, levels = picked ? effortsOf(picked) : EFFORTS
  useEffect(() => { if (open) requestAnimationFrame(() => box.current?.querySelector<HTMLElement>('[data-row][aria-pressed=true]')?.focus()) }, [open])
  const leave = () => { close(); at.current?.querySelector('button')?.focus() }
  const key = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return leave() }
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!step) return
    const rows = [...box.current!.querySelectorAll<HTMLElement>('[data-row]')], i = rows.findIndex(r => r.parentElement!.contains(document.activeElement)); e.preventDefault(); rows[(i + step + rows.length) % rows.length]?.focus()
  }
  const row = ({ m, name, note, on, all }: { m: Model | null; name: string; note?: string; on: boolean; all?: Model[] }) => {
    const i = all && m ? all.indexOf(m) : 0, turn = (to: number) => { const next = all?.[to]; if (next) { setShown(s => ({ ...s, [next.family!]: next.id })); use(next.id) } }
    return <li key={all ? name : m?.id ?? ''} className={`flex items-center rounded-ctl transition-colors ${on ? 'bg-accent/14' : 'hover:bg-text/7'}`}>
      <button type="button" data-row aria-label={m && all ? `${name} ${m.version}` : name} aria-pressed={on} onClick={() => { use(m?.id ?? null); leave() }} onKeyDown={e => { if (!all) return; if (e.key === 'ArrowLeft') { e.preventDefault(); turn(i + 1) } if (e.key === 'ArrowRight') { e.preventDefault(); turn(i - 1) } }} className="flex min-w-0 flex-1 items-center gap-2 rounded-ctl py-1.5 pr-2 pl-1.5 text-left"><span className="grid w-5 shrink-0 place-items-center">{on && <Mark size={18} />}</span><span className="min-w-0"><span className="block truncate">{name}</span>{note && <span className="block truncate text-[0.82rem] text-muted">{note}</span>}</span></button>
      {all && m && <span className="mr-1.5 flex items-center text-[0.9rem]"><Turn label={`${name}: ${t('older')}`} off={i >= all.length - 1} go={() => turn(i + 1)}><ChevronLeft size={16} /></Turn><span aria-live="polite" className="w-7 text-center tabular-nums">{m.version}</span><Turn label={`${name}: ${t('newer')}`} off={i <= 0} go={() => turn(i - 1)}><ChevronRight size={16} /></Turn></span>}</li>
  }
  return <span ref={at} data-perch="3" className="see flex min-w-0 max-w-64 rounded-ctl border border-line bg-surface">
    <button type="button" aria-haspopup="true" aria-expanded={open} aria-label={`${t('model')}: ${picked?.name ?? t('auto')}${real && real !== 'auto' ? `, ${t(`ef.${real}`)}` : ''}`} onClick={() => setOpen(!open)} className="select min-w-0 px-2.5 py-1.5 text-text"><span className="truncate">{picked?.name.replace('Claude ', '') ?? (router.enabled ? t('auto') : routed ?? t('auto'))}{real && real !== 'auto' && <span className="ml-1.5 text-muted">{t(`ef.${real}`)}</span>}</span><svg viewBox="0 0 12 12" aria-hidden className="chevron"><path d="M2.5 4.5 6 8l3.5-3.5" /></svg></button>
    <Pop open={open} anchor={at} onClose={close} align="end" wide={318} tall={560}><div ref={box} role="group" aria-label={t('model')} onKeyDown={key} className="p-1.5">
      <ul className="space-y-0.5">{row({ m: null, name: t('auto'), note: router.enabled ? t('autoNote') : routed, on: !picked })}
        {families.map(({ f, all }) => { const m = all.find(x => x.id === pickedModel) ?? all.find(x => x.id === shown[f]) ?? all[0]!; return row({ m, all, name: title(f), note: t(`fam.${f}` as Key), on: m.id === pickedModel }) })}
        {local.map(m => row({ m, name: m.name, note: t('onThisPC'), on: m.id === pickedModel }))}</ul>
      <div className="mt-2 border-t border-line px-1.5 pt-2.5 pb-1"><p className="mb-2 flex justify-between gap-3"><span>{t('effort')}</span><span className="truncate text-[0.86rem] text-muted">{t(levels.length ? `efn.${effort}` : 'efNone')}</span></p>
        <div role="radiogroup" aria-label={t('effort')} className="grid grid-cols-3 gap-1">{(['auto', ...EFFORTS] as const).map(e => { const can = e === 'auto' ? levels.length > 0 : levels.includes(e); return <button key={e} type="button" role="radio" aria-checked={real === e && levels.length > 0} disabled={!can} onClick={() => save({ effort: e })} className={`press rounded-ctl border px-2 py-1 text-[0.88rem] transition-colors disabled:opacity-35 ${real === e && levels.length ? 'border-accent bg-accent/16' : 'border-line enabled:hover:border-muted/50'}`}>{t(`ef.${e}`)}</button> })}</div></div>
    </div></Pop></span>
}
const Turn = ({ label, off, go, children }: { label: string; off: boolean; go: () => void; children: React.ReactNode }) => <button type="button" aria-label={label} title={label} disabled={off} onClick={go} className="press grid size-7 place-items-center rounded-ctl text-muted enabled:hover:bg-text/9 enabled:hover:text-text disabled:opacity-25">{children}</button>
