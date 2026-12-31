import { itemIcon, loadSkin, mountModel, type Model } from '@nexus/buddy'
import { dress, ITEMS, METALS, type Item, type Slot, type Wears } from '@nexus/core'
import { useEffect, useRef, useState } from 'react'
import { useT, type Key } from '../i18n.ts'
import { api, attempt, save, useNexus } from '../store.ts'
import { Button, Section } from './ui.tsx'

/** The buddy on its stand, as it is dressed now. */
export function Stand({ act, className, handle }: { act?: 'idle' | 'dance' | 'happy' | 'wave'; className?: string; handle?: { current: Model | null } }) {
  const t = useT(), ref = useRef<HTMLCanvasElement>(null), model = useRef<Model | null>(null), { buddy: b, theme } = useNexus(s => s.settings)
  useEffect(() => { model.current = mountModel(ref.current!, { wears: b.wears, accent: theme.colors.accent, act, calm: !theme.animations }); if (handle) handle.current = model.current; return () => { model.current?.destroy(); model.current = null; if (handle) handle.current = null } }, []) // eslint-disable-line
  useEffect(() => { model.current?.set({ wears: b.wears, accent: theme.colors.accent, act }) }, [b.wears, theme.colors.accent, act])
  useEffect(() => { let on = true; if (b.skin) void loadSkin(b.skin).then(skin => { if (on) model.current?.set({ skin }) }, () => {}); else model.current?.set({ skin: null }); return () => { on = false } }, [b.skin])
  return <canvas ref={ref} role="img" aria-label={t('turnMe')} title={t('turnMe')} className={`cursor-grab touch-none active:cursor-grabbing ${className}`} />
}
export function Level() {
  const t = useT(), p = useNexus(s => s.progress); if (!p) return null
  return <div><div className="flex flex-wrap items-baseline justify-between gap-x-3"><span className="title text-[1.7rem] whitespace-nowrap">{t('level')} {p.level}</span><span className="text-[0.9rem] text-muted">{p.left} XP {t('xpLeft')}</span></div><div role="progressbar" aria-label={t('level')} aria-valuenow={Math.round(p.part * 100)} className="xp mt-2"><span style={{ width: `${p.part * 100}%` }} /></div></div>
}
const GROUPS: { name: Key; slots: Slot[] }[] = [{ name: 'sl.armor', slots: ['head', 'chest', 'legs', 'feet'] }, { name: 'sl.hand', slots: ['hand'] }, { name: 'sl.back', slots: ['back'] }, { name: 'sl.more', slots: ['shoulder', 'pocket', 'magic'] }]
/** Everything the buddy has earned, and what it wears. */
export function Wardrobe() {
  const t = useT(), { buddy: b, language } = useNexus(s => s.settings), p = useNexus(s => s.progress), [at, setAt] = useState<Item | null>(null), l = language === 'fr' ? 1 : 0
  useEffect(() => { void attempt(api.progress()).then(progress => { if (progress) useNexus.setState({ progress, gained: [] }) }) }, [])
  const level = p?.level ?? 1, wear = (w: Wears) => save({ buddy: { ...b, wears: w } }), shown = at ?? p?.next ?? null
  const cell = (i: Item) => { const has = i.level <= level, on = b.wears[i.slot] === i.id; return <button key={i.id} type="button" aria-pressed={on} aria-disabled={!has} aria-label={`${i.name[l]}${has ? '' : `, ${t('locked')} ${i.level}`}`} onPointerEnter={() => setAt(i)} onPointerLeave={() => setAt(null)} onFocus={() => setAt(i)} onBlur={() => setAt(null)} onClick={() => { if (has) void wear({ ...b.wears, [i.slot]: on ? null : i.id }) }} className={`cell ${on ? 'on' : ''} ${has ? '' : 'locked'}`}><img alt="" src={itemIcon(i.id)} draggable={false} />{!has && <span aria-hidden>{i.level}</span>}</button> }
  return <Section title={t('wardrobe')} hint={t('wardrobeHint')} action={<div className="flex shrink-0 gap-2 whitespace-nowrap"><Button onClick={() => wear(dress(Object.fromEntries(Object.entries(b.wears).filter(([k]) => !GROUPS[0]!.slots.includes(k as Slot))) as Wears, ITEMS.filter(i => i.metal && i.level <= level)))}>{t('bestOf')}</Button><Button kind="quiet" onClick={() => wear({ head: null, chest: null, legs: null, feet: null, back: null, hand: null, shoulder: null, pocket: null, magic: null })}>{t('takeOff')}</Button></div>}>
    <div className="grid gap-x-8 gap-y-5 min-[760px]:grid-cols-[13rem_minmax(0,1fr)]"><div><Stand className="h-76 w-full" /><Level /></div>
      <div className="min-w-0"><div className="grid gap-5">{GROUPS.map(g => <div key={g.name}><h3 className="mb-2 text-[0.93rem] text-muted">{t(g.name)}</h3>{g.name === 'sl.armor' ? <div className="grid w-fit grid-cols-[repeat(5,auto)] gap-1.5">{g.slots.flatMap(s => METALS.map(m => cell(ITEMS.find(i => i.slot === s && i.metal === m)!)))}</div> : <div className="flex flex-wrap gap-1.5">{ITEMS.filter(i => g.slots.includes(i.slot)).map(cell)}</div>}</div>)}</div>
        <p aria-live="polite" className="mt-5 min-h-12">{shown && <><b className="font-semibold">{!at && `${t('nextItem')}: `}{shown.name[l]}</b>{shown.level > level && <span className="text-muted">, {t('locked').toLowerCase()} {shown.level}</span>}<span className="block text-[0.93rem] text-muted">{shown.does[l]}</span></>}</p></div></div>
  </Section>
}
