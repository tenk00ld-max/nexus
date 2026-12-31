import { loadSkin, mountBuddy, type Buddy, type Moment } from '@nexus/buddy'
import { ArrowUpRight, Check, Square, X, Zap } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { isLong, type Desk, type Pane, type SmallRemote } from '../../../shared/small.ts'
import { lineFor } from '../buddy-lines.ts'
import { Button, Icon, Mark } from '../components/ui.tsx'
import { stepOf } from '../components/Work.tsx'
import { useT } from '../i18n.ts'
import { useNexus } from '../store.ts'
import { ledges } from './ledges.ts'
import { applyTheme } from '../theme-dom.ts'
import '../style.css'

declare global { interface Window { small: SmallRemote } }
const small = window.small
const ago = (since: number) => { const s = Math.max(0, Math.round((Date.now() - since) / 1000)); return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')}` }

function Card({ children, at, tone }: { children: ReactNode; at?: { x: number; y: number }; tone?: boolean }) {
  return <div id="card" role={tone ? 'alertdialog' : 'status'} className={`desk-card arrive ${tone ? 'border-accent/60!' : ''}`} style={at ? { left: Math.max(12, Math.min(innerWidth - 372, at.x - 180)), bottom: Math.max(12, Math.min(innerHeight - 260, innerHeight - at.y + useNexus.getState().settings.buddy.height + 14)) } : { right: 20, bottom: 14 }}>{children}</div>
}
const dress = (d: Desk) => { useNexus.setState({ settings: d.settings as never }); applyTheme(d.settings.theme, d.settings.language) }
function App({ first }: { first: Desk }) {
  const t = useT(), [desk, setDesk] = useState<Desk>(first), [open, setOpen] = useState<{ x: number; y: number } | null>(null), [ready, setReady] = useState(false), [placed, setPlaced] = useState(false), [, beat] = useState(0), panes = useRef<Pane[]>([]), buddy = useRef<Buddy | null>(null), now = useRef(desk), told = useRef(0); now.current = desk
  useEffect(() => {
    small.onDesk(d => { dress(d); setDesk(d) }); small.onPanes(p => { panes.current = p; setPlaced(true) })
    // The window lets the mouse through, except over what can be used.
    let on = false; const move = (e: MouseEvent) => { const over = !!drag.current || !!document.elementFromPoint(e.clientX, e.clientY)?.closest('#card, button'); if (over !== on) { on = over; void small.over(over) } }
    const drag = { current: false }, down = () => { drag.current = true }, up = () => { drag.current = false }
    addEventListener('mousemove', move); addEventListener('pointerdown', down); addEventListener('pointerup', up); return () => { removeEventListener('mousemove', move); removeEventListener('pointerdown', down); removeEventListener('pointerup', up) }
  }, [])
  const ask = desk.ask, news = ask ? null : desk.news, card = !!ask || !!news, out = desk.roam || card, shown = out && placed, panel = !card && desk.roam ? open : null, held = useRef(false); held.current = !!panel
  useEffect(() => { if (card) setOpen(null) }, [card])
  // It comes down once it is known where the windows are, or after a moment where that cannot be told.
  useEffect(() => { if (!out) return setPlaced(false); const id = setTimeout(() => setPlaced(true), 2500); return () => clearTimeout(id) }, [out])
  // ---- the buddy
  useEffect(() => {
    if (!shown) return; const { buddy: b, theme } = desk.settings, line = (m: Moment) => now.current.settings.buddy.talks && !held.current ? lineFor(m, now.current.settings.language, now.current.settings.person.name) : null
    const perches = () => { const c = document.getElementById('card'), d = now.current; if (c && (d.ask || d.news)) { const r = c.getBoundingClientRect(); return [{ left: r.left + 24, right: r.right - 24, y: r.top + 1, bottom: r.bottom, key: 'card' }] } return ledges(panes.current, innerWidth, innerHeight, d.settings.buddy.height) }
    const m = buddy.current = mountBuddy({ perches, walls: () => [{ x: 0, side: -1, top: 0, bottom: innerHeight, key: 'left' }, { x: innerWidth, side: 1, top: 0, bottom: innerHeight, key: 'right' }], talk: line, wears: b.wears, height: b.height, accent: theme.colors.accent, calm: !theme.animations, sleepAfter: b.sleepAfter, label: 'Buddy',
      poked: () => { const d = now.current; if (d.ask || d.news) return false; const spot = buddy.current!.spot; setOpen(o => o ? null : { ...spot }); return true } })
    if (b.skin) void loadSkin(b.skin).then(skin => { if (buddy.current === m) m?.set({ skin }) }, () => {})
    return () => { m?.destroy(); buddy.current = null }
  }, [shown, desk.settings.buddy.skin]) // eslint-disable-line
  const s = desk.settings; useEffect(() => { buddy.current?.set({ wears: s.buddy.wears, height: s.buddy.height, accent: s.theme.colors.accent, calm: !s.theme.animations, sleepAfter: s.buddy.sleepAfter }) }, [s.buddy, s.theme.colors.accent, s.theme.animations]) // eslint-disable-line
  useEffect(() => { buddy.current?.set({ stay: !!panel }) }, [panel])
  const works = desk.works, work = works[0], step = work && (work.writing ? t('dkWrites') : work.step || work.tool ? [work.tool && (stepOf(work.tool) ? t(stepOf(work.tool)!) : work.tool), work.step].filter(Boolean).join(': ') : t('thinking'))
  const mood = ask ? 'think' : news ? news.ok ? 'happy' : 'sad' : work ? work.writing ? 'write' : 'think' : 'free'
  useEffect(() => { buddy.current?.mood(mood); if (mood !== 'happy' && mood !== 'sad') return; const id = setTimeout(() => buddy.current?.mood('free'), 3000); return () => clearTimeout(id) }, [mood, news?.id, shown])
  // Says where it is at, but not at every step.
  useEffect(() => { if (!step || card || panel || !s.buddy.talks || Date.now() - told.current < 14_000) return; told.current = Date.now(); buddy.current?.say(step.length > 60 ? `${step.slice(0, 58)}…` : step, 4) }, [step]) // eslint-disable-line
  useEffect(() => { if (!panel) return; const id = setInterval(() => beat(n => n + 1), 1000); return () => clearInterval(id) }, [panel])
  // A yes must be meant: the buttons wait until they have been seen.
  useEffect(() => { setReady(false); const id = setTimeout(() => setReady(true), 700); return () => clearTimeout(id) }, [ask?.id])
  // News waits for someone to be there, then goes by itself.
  useEffect(() => { if (!news) return; let id = 0; const there = () => { id ||= window.setTimeout(() => void small.seen(news.id), 20_000) }; addEventListener('mousemove', there); return () => { removeEventListener('mousemove', there); clearTimeout(id) } }, [news?.id]) // eslint-disable-line
  if (ask) return <Card tone><p className="flex items-center gap-2 font-semibold"><Mark size={20} />{t('dkNeeds')}{desk.asks > 1 && <span className="ml-auto text-[0.86rem] font-normal text-muted">1 / {desk.asks}</span>}</p><p className="mt-1 text-[0.93rem] text-muted">{t(`ac.${ask.kind}`)}{ask.title && `, ${ask.title}`}</p>
    {isLong(ask) ? <p className="mt-2 text-[0.93rem]">{t('dkLong')}</p> : <pre className="mt-2 max-h-52 overflow-auto rounded-ctl border border-line bg-text/5 px-3 py-2 font-mono text-[0.84rem] whitespace-pre-wrap wrap-anywhere">{ask.what}</pre>}
    <div className="mt-3 flex gap-2">{!isLong(ask) && <Button kind="main" disabled={!ready} onClick={() => small.answer(ask.id, true)}>{t('acOnce')}</Button>}<Button kind={isLong(ask) ? 'main' : 'soft'} onClick={() => small.open(ask.conversationId)}>{t('acSee')}</Button><Button kind="quiet" disabled={!ready} onClick={() => small.answer(ask.id, false)}>{t('acNo')}</Button></div></Card>
  if (news) return <Card><div className="flex items-start gap-2"><button type="button" className="min-w-0 flex-1 text-left" onClick={() => small.open(news.conversationId)}><b className="flex items-center gap-2 font-semibold">{news.ok ? <Check size={17} className="text-accent" /> : <Mark size={18} />}{t(news.ok ? 'dkDone' : 'dkFailed')}</b>{news.title && <span className="mt-0.5 block truncate">{news.title}</span>}{news.text && <span className="mt-1 line-clamp-2 block text-[0.92rem] text-muted">{news.text}</span>}</button><Icon label={t('close')} onClick={() => small.seen(news.id)}><X size={15} /></Icon></div></Card>
  if (!panel) return null
  return <Card at={panel}><div className="flex items-center gap-2"><b className="flex-1 font-semibold">{t(works.length ? 'dkWorking' : 'buddy')}</b><Icon label={t('close')} onClick={() => setOpen(null)}><X size={15} /></Icon></div>
    {works.length ? <ul className="mt-1 grid gap-2.5">{works.slice(0, 3).map((w, i) => <li key={w.id} className="flex items-start gap-2"><button type="button" className="min-w-0 flex-1 text-left" onClick={() => small.open(w.id)}><span className="block truncate">{w.title || 'NEXUS'}</span><span className="block truncate text-[0.9rem] text-muted">{i ? '' : `${step}, `}{t('dkSince')} {ago(w.since)}</span></button><Icon label={t('stop')} onClick={() => small.stop(w.id)}><Square size={13} fill="currentColor" /></Icon></li>)}</ul> : <p className="mt-1 text-muted">{t('dkIdle')}</p>}
    <div className="mt-3 flex gap-2"><Button kind="main" onClick={() => { setOpen(null); void small.quick() }}><Zap size={15} />{t('dkAsk')}</Button><Button onClick={() => { setOpen(null); void small.open(work?.id ?? null) }}><ArrowUpRight size={15} />{t('quickOpen')}</Button></div></Card>
}
void small.ready().then(d => { dress(d as Desk); createRoot(document.getElementById('root')!).render(<App first={d as Desk} />) })
