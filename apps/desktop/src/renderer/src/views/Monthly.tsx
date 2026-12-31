import type { Model } from '@nexus/buddy'
import { itemIcon } from '@nexus/buddy'
import { item, type Month } from '@nexus/core'
import { ChevronLeft, ChevronRight, Copy, Download } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { MonthReport } from '../../../shared/api.ts'
import { Select } from '../components/Pop.tsx'
import { Button, Mark } from '../components/ui.tsx'
import { Stand } from '../components/Wardrobe.tsx'
import { useT, type Key } from '../i18n.ts'
import { monthName, span } from '../month.ts'
import { api, attempt, useNexus } from '../store.ts'

const upper = (s: string) => s[0]!.toUpperCase() + s.slice(1)
/** What was deleted since is one line, at the end. */
const tidy = (m: MonthReport): MonthReport => { const there = m.places.filter(p => m.names[p.id]), gone = m.places.filter(p => !m.names[p.id]); return { ...m, places: there.length && gone.length ? [...there.slice(0, 4), { id: '', sent: gone.reduce((n, p) => n + p.sent, 0), share: 0 }] : there } }
/** Counts up once, when its page opens. */
function Big({ n, className = '' }: { n: number; className?: string }) {
  const { language, theme } = useNexus(s => s.settings), [at, setAt] = useState(theme.animations ? 0 : n)
  useEffect(() => { if (!theme.animations || matchMedia('(prefers-reduced-motion: reduce)').matches) return setAt(n); let id = 0; const from = performance.now(), go = (now: number) => { const k = Math.min(1, (now - from) / 1100); setAt(Math.round(n * (1 - (1 - k) ** 4))); if (k < 1) id = requestAnimationFrame(go) }; id = requestAnimationFrame(go); return () => cancelAnimationFrame(id) }, [n]) // eslint-disable-line
  return <span className={`month-big ${className}`} aria-label={n.toLocaleString(language)}>{at.toLocaleString(language)}</span>
}
/** The month as a landscape: a column of blocks for each day. The buddy likes the sign on the summit. */
function Land({ m }: { m: Month }) {
  const t = useT(), { language } = useNexus(s => s.settings), high = Math.max(1, ...m.calendar), n = m.calendar[m.bestDay - 1]!
  const day = new Date(`${m.month}-${String(m.bestDay).padStart(2, '0')}T12:00`).toLocaleDateString(language, { day: 'numeric', month: 'long' })
  return <div className="land" role="img" aria-label={`${t('mBest')}: ${day}, ${n}`}><div data-perch="1" className="land-sign" style={{ left: `clamp(5.5rem, ${(m.bestDay - 0.5) / m.days * 100}%, calc(100% - 5.5rem))` }}>{day}, {n}</div>{m.calendar.map((v, i) => <span key={i} title={`${i + 1}: ${v}`} style={{ '--h': v ? Math.max(1, Math.round(v / high * 10)) : 0, '--i': i } as CSSProperties} className={i === m.bestDay - 1 ? 'best' : ''} />)}</div>
}
/** Twenty-four hours around a dial, midnight on top. */
function Dial({ m }: { m: Month }) {
  const high = Math.max(1, ...m.hours); return <svg viewBox="-110 -110 220 220" className="h-80 w-full" role="img" aria-label={`${m.bestHour} h`}>{m.hours.map((v, h) => <rect key={h} x={-7} y={-44 - 56 * v / high - 3} width={14} height={56 * v / high + 3} rx={2} transform={`rotate(${h * 15})`} fill={h === m.bestHour ? 'var(--accent)' : 'color-mix(in srgb, var(--text) 26%, transparent)'}><title>{`${h} h: ${v}`}</title></rect>)}<text textAnchor="middle" dominantBaseline="central" fill="var(--text)" fontSize="26" style={{ fontFamily: 'var(--title-font)' }}>{m.bestHour} h</text></svg>
}
const Fact = ({ value, label }: { value: string; label: string }) => <div><dd className="title text-[1.9rem]">{value}</dd><dt className="text-muted">{label}</dt></div>

/** A picture to share. No project is named in it. */
async function poster(m: Month, who: string | null, say: { month: string; kind: string; facts: [string, string][] }): Promise<string> {
  const css = getComputedStyle(document.documentElement), v = (n: string) => css.getPropertyValue(n).trim(), c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = 1080; c.height = 1350; await document.fonts.ready
  const [bg, text, muted, accent] = [v('--bg'), v('--text'), v('--muted'), v('--accent')], font = v('--title-font') || 'sans-serif'; g.fillStyle = bg; g.fillRect(0, 0, 1080, 1350)
  const w = 940 / m.days, high = Math.max(1, ...m.calendar); m.calendar.forEach((n, i) => { const k = n ? Math.max(1, Math.round(n / high * 10)) : 0; for (let j = 0; j < k; j++) { g.fillStyle = accent; g.globalAlpha = i === m.bestDay - 1 ? 1 : 0.35 + j * 0.03; g.fillRect(70 + i * w + 2, 1240 - (j + 1) * 24 + 2, w - 4, 20) } }); g.globalAlpha = 1
  const line = (s: string, x: number, y: number, size: number, fill: string, weight = 350, room = 940) => { g.font = `${weight} ${size}px ${font}`; while (g.measureText(s).width > room && size > 20) g.font = `${weight} ${--size}px ${font}`; g.fillStyle = fill; g.fillText(s, x, y) }
  line(say.month, 70, 150, 100, text); line(say.kind, 70, 215, 46, accent, 500)
  if (who) { const i = new Image(); i.src = who; await i.decode(); const h = 840; g.imageSmoothingEnabled = false; g.drawImage(i, 1120 - h * i.width / i.height, 180, h * i.width / i.height, h) }
  say.facts.forEach(([a, b], i) => { line(a, 70, 350 + i * 145, 76, text, 350, 500); line(b, 70, 392 + i * 145, 30, muted, 400, 500) }); line('NEXUS', 70, 1306, 30, muted, 500); return c.toDataURL('image/png')
}

export function Monthly() {
  const t = useT(), { language: lang } = useNexus(s => s.settings), wanted = useNexus(s => s.month), [months, setMonths] = useState<string[] | null>(null), [m, setM] = useState<MonthReport | null | undefined>(null), [at, setAt] = useState(0), [done, setDone] = useState(false), model = useRef<Model | null>(null), names = useNexus(s => s.models), n = (x: number) => x.toLocaleString(lang)
  useEffect(() => { void attempt(api.months()).then(x => setMonths(x ?? [])) }, [])
  const id = wanted ?? months?.[0]; useEffect(() => { if (id) { setAt(0); void attempt(api.month(id)).then(x => setM(x && tidy(x))) } }, [id])
  const pages = useMemo(() => !m?.sent ? [] : (['open', 'sent', m.places.length && 'place', 'hours', m.answers && 'claude', 'buddy', 'kind'] as const).filter(x => !!x), [m]), page = pages[Math.min(at, pages.length - 1)], go = (d: number) => setAt(a => Math.max(0, Math.min(pages.length - 1, a + d))), move = useRef(go); move.current = go
  useEffect(() => { const key = (e: KeyboardEvent) => { if ((e.target as HTMLElement).closest('input, textarea, [role=listbox], .select')) return; if (e.key === 'ArrowRight') move.current(1); if (e.key === 'ArrowLeft') move.current(-1) }; addEventListener('keydown', key); return () => removeEventListener('keydown', key) }, [])
  const stands = page === 'open' || page === 'buddy' || page === 'kind'; useEffect(() => { useNexus.setState({ posing: stands }); return () => useNexus.setState({ posing: false }) }, [stands])
  if (!months || id && !m) return null
  const name = m ? upper(monthName(m.month, lang, true)) : '', change = m && m.before >= 5 ? Math.round((m.sent / m.before - 1) * 100) : null, kind = (x: Month) => t(`k.${x.kind}` as Key), more = (k: Key, v: string | number) => t(k).replace('{n}', typeof v === 'number' ? n(v) : v)
  const share = () => poster(m!, model.current?.picture() ?? null, { month: name, kind: kind(m!), facts: [[n(m!.sent), t('mSent')], [n(m!.placeCount), t('mPlaces')], [span(m!.ms, lang), t('mClaude')], [`${t('level')} ${m!.to}`, t('mBuddy')]] })
  return <div className="h-full overflow-y-auto px-6 pt-1 pb-5"><div className="mx-auto flex min-h-full max-w-[66rem] flex-col">
    <header className="flex items-center gap-4"><h1 className="font-semibold whitespace-nowrap">{t('month')}</h1>{months.length > 0 && <Select className="w-fit" label={t('month')} value={id!} options={[...new Set([id!, ...months])].map(x => ({ id: x, name: upper(monthName(x, lang, true)) }))} onChange={x => useNexus.setState({ month: x })} />}</header>
    {!page ? <div className="grid flex-1 place-items-center"><div className="frame hello max-w-[34rem] px-8 py-9"><h2 className="title text-[2rem]">{t('mEmpty')}</h2><p className="mt-3 text-muted">{t('mEmptyNote')}</p><Button kind="main" className="mt-6" onClick={() => useNexus.setState({ view: 'workspace' })}>{t('mStart')}</Button></div></div> : m && <>
      <section key={`${m.month}-${page}`} aria-live="polite" className="month-page frame mt-4 grid flex-1 content-center gap-8 overflow-hidden px-6 py-8 min-[900px]:px-12">
        {page === 'open' && <div className="grid items-center gap-6 min-[820px]:grid-cols-[minmax(0,1fr)_18rem]"><div><h2 className="title text-[clamp(3rem,8vw,6.4rem)]" data-perch="2">{name}</h2><p className="mt-5 max-w-[34ch] text-[1.25rem] text-muted">{t('mIntro')}</p></div><Stand act="wave" className="h-96 w-full" /></div>}
        {page === 'sent' && <><div><Big n={m.sent} /><h2 className="mt-1 text-[1.35rem]">{t('mSent')}{change !== null && change !== 0 && <span className="text-muted">, {more(change > 0 ? 'mMore' : 'mLess', `${Math.abs(change)} %`)}</span>}</h2></div><Land m={m} /><dl className="grid grid-cols-2 gap-6 min-[820px]:grid-cols-4"><Fact value={`${m.active} / ${m.days}`} label={t('mDays')} /><Fact value={n(m.streak)} label={t('mStreak')} /><Fact value={n(m.wordsSent)} label={t('mWords')} /><Fact value={m.spoken ? n(m.spoken) : n(m.conversations)} label={t(m.spoken ? 'mSpoken' : 'mTalks')} /></dl></>}
        {page === 'place' && <><div><p className="text-[1.2rem] text-muted">{t('mPlace')}</p><h2 className="title mt-2 text-[clamp(2.4rem,6.5vw,5rem)] wrap-anywhere" data-perch="2">{m.names[m.places[0]!.id] ?? t('mGone')}</h2></div><ol className="grid gap-3">{m.places.slice(0, 5).map((p, i) => <li key={p.id} className="strata" style={{ '--w': `${Math.max(3, p.sent / Math.max(...m.places.map(x => x.sent)) * 100)}%`, '--i': i } as CSSProperties}><span className="flex justify-between gap-4"><span className="truncate">{m.names[p.id] ?? t('mGone')}</span><span className="text-muted">{n(p.sent)}</span></span><span className="bar" /></li>)}</ol></>}
        {page === 'hours' && <div className="grid items-center gap-8 min-[820px]:grid-cols-2"><div><h2 className="title text-[clamp(2.2rem,5vw,4rem)]" data-perch="2">{more('mHour', `${m.bestHour} h`)}</h2><p className="mt-4 max-w-[36ch] text-[1.15rem] text-muted">{t(m.bestHour >= 22 || m.bestHour < 5 ? 'mLate' : m.bestHour < 9 ? 'mSoon' : 'mDay')}</p></div><Dial m={m} /></div>}
        {page === 'claude' && <><div><h2 className="month-big" data-perch="2">{span(m.ms, lang)}</h2><p className="mt-2 text-[1.35rem]">{t('mClaude')}</p></div><dl className="grid grid-cols-2 gap-6 min-[820px]:grid-cols-4"><Fact value={n(m.steps)} label={t('mSteps')} /><Fact value={n(m.files)} label={t('mFiles')} /><Fact value={span(m.longest, lang)} label={t('mLongest')} /><Fact value={n(m.wordsRead)} label={t('mRead')} /></dl>{m.models.length > 0 && <p className="text-[1.1rem]"><span className="text-muted">{t('mModel')}</span> {names.find(x => x.id === m.models[0]!.id)?.name ?? m.models[0]!.id.split('/').at(-1)}, {Math.round(m.models[0]!.share * 100)} %</p>}</>}
        {page === 'buddy' && <div className="grid items-center gap-6 min-[820px]:grid-cols-[18rem_minmax(0,1fr)]"><Stand act="dance" className="h-96 w-full" /><div><h2 className="title text-[clamp(2.2rem,5vw,4rem)]">{m.to > m.from ? t('mGrew').replace('{a}', String(m.from)).replace('{b}', String(m.to)) : `${t('level')} ${m.to}`}</h2><p className="mt-3 text-[1.15rem] text-muted">{more('mXp', m.xp)}</p>{m.gained.length > 0 && <ul className="mt-6 flex flex-wrap gap-2">{m.gained.map((g, i) => <li key={g} className="cell fan" style={{ '--i': i * 2 } as CSSProperties} title={item(g)?.name[lang === 'fr' ? 1 : 0]}><img alt={item(g)?.name[lang === 'fr' ? 1 : 0]} src={itemIcon(g)} /></li>)}</ul>}</div></div>}
        {page === 'kind' && <div className="grid items-center gap-6 min-[820px]:grid-cols-[minmax(0,1fr)_18rem]"><div><p className="text-[1.2rem] text-muted">{t('mKind')}</p><h2 className="title mt-2 text-[clamp(2.6rem,6.5vw,5.2rem)]">{kind(m)}</h2><p className="mt-4 max-w-[38ch] text-[1.15rem]">{t(`kn.${m.kind}` as Key)}</p><div className="mt-8 flex flex-wrap gap-2"><Button kind="main" onClick={async () => { await attempt(share().then(p => api.savePicture(`nexus-${m.month}.png`, p))) }}><Download size={16} />{t('mSave')}</Button><Button onClick={async () => { const p = await attempt(share()); if (!p) return; const bytes = Uint8Array.from(atob(p.split(',')[1]!), c => c.charCodeAt(0)); await attempt(navigator.clipboard.write([new ClipboardItem({ 'image/png': new Blob([bytes], { type: 'image/png' }) })])); setDone(true); setTimeout(() => setDone(false), 1800) }}><Copy size={16} />{t(done ? 'copied' : 'mCopy')}</Button></div><p className="mt-3 text-[0.9rem] text-muted">{t('mShareNote')}</p></div><Stand act="happy" className="h-96 w-full" handle={model} /></div>}
      </section>
      <nav aria-label={t('month')} className="mt-4 flex items-center gap-3"><Button disabled={!at} onClick={() => go(-1)}><ChevronLeft size={16} />{t('mBack')}</Button><div className="flex flex-1 justify-center gap-1.5">{pages.map((p, i) => <button key={p} type="button" aria-label={`${i + 1} / ${pages.length}`} aria-current={i === at ? 'step' : undefined} onClick={() => setAt(i)} className="grid h-8 w-8 place-items-center"><Mark size={i === at ? 22 : 11} /></button>)}</div>{at < pages.length - 1 ? <Button kind="main" onClick={() => go(1)}>{t('mNext')}<ChevronRight size={16} /></Button> : <Button onClick={() => setAt(0)}>{t('mAgain')}</Button>}</nav></>}
  </div></div>
}
