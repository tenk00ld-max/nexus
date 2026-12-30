import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Dimension, KingAct } from '../dimension.ts'
import { ghost, IN, LASTS } from '../paranoia.ts'
import { buddyRef, holeAt, holeRef } from '../secret.ts'
import { api, attempt, open as openChat, useNexus } from '../store.ts'

const CODE = ['arrowup', 'arrowup', 'arrowdown', 'arrowdown', 'arrowleft', 'arrowright', 'arrowleft', 'arrowright', 'b', 'a']
const PARANOIA = 'https://paranoiastudio.fr/'
const TEXT = {
  fr: {
    why: 'Pourquoi t’as fait ça ?!',
    lines: [['talk', 'Hé. NEXUS, c’est pour utiliser l’IA d’une manière plus agréable.'], ['scold', 'Pas pour torturer ton buddy !'], ['scold', 'Alors au lieu de faire ça, avance dans tes projets.'], ['cheer', 'D’ailleurs, en parlant de projet… voilà le mien !']],
    crystal: ['Crystal SMP', 'Mon serveur Minecraft'], paranoia: ['Paranoia Client', 'Le client Minecraft de mon ami'], back: ['Revenir à NEXUS', 'Au boulot'],
    nul: 'Pfff… nul. Bref, va bien travailler.', off: 'Bon choix. Je t’y envoie !', skip: 'Clique pour continuer'
  },
  en: {
    why: 'Why did you do that?!',
    lines: [['talk', 'Hey. NEXUS is there to make using AI more pleasant.'], ['scold', 'Not to torture your buddy!'], ['scold', 'So instead of doing that, get on with your projects.'], ['cheer', 'Speaking of projects… here is mine!']],
    crystal: ['Crystal SMP', 'My Minecraft server'], paranoia: ['Paranoia Client', 'My friend’s Minecraft client'], back: ['Back to NEXUS', 'To work'],
    nul: 'Pfff… boring. Anyway, go and work well.', off: 'Good pick. Off you go!', skip: 'Click to go on'
  }
}
/** Everything on screen except the hole and what holds it. */
function around(hole: HTMLElement, top: HTMLElement) {
  const out: HTMLElement[] = []
  for (let e: HTMLElement | null = hole; e && e !== top; e = e.parentElement) for (const s of e.parentElement!.children) if (s !== e && s instanceof HTMLElement) out.push(s)
  return out
}
type Phase = 'off' | 'why' | 'suck' | 'there' | 'ghost' | 'back'

export function Secret() {
  const lang = useNexus(s => s.settings.language), T = TEXT[lang], [phase, setPhase] = useState<Phase>('off'), [step, setStep] = useState(0), [said, setSaid] = useState(''), [bye, setBye] = useState<string | null>(null)
  const was = useRef<{ css: string | null; zoom: number }>({ css: null, zoom: 0.92 }), pulled = useRef<HTMLElement[]>([]), back = useRef<{ view: ReturnType<typeof useNexus.getState>['view']; active: string | null } | null>(null), stage = useRef<HTMLCanvasElement>(null), veil = useRef<HTMLDivElement>(null), dim = useRef<Dimension | null>(null), from = useRef(holeAt()), timers = useRef<number[]>([]), busy = useRef(false)
  const later = useCallback((ms: number, f: () => void) => { timers.current.push(window.setTimeout(f, ms)) }, [])
  const root = () => document.getElementById('root')!
  const calm = () => !useNexus.getState().settings.theme.animations || matchMedia('(prefers-reduced-motion: reduce)').matches

  const reset = useCallback(() => {
    useNexus.setState({ summon: false })
    timers.current.forEach(clearTimeout); timers.current = []; dim.current?.destroy(); dim.current = null
    const c = document.querySelector<HTMLCanvasElement>('[data-hole]'); if (c && was.current.css !== null) { c.style.cssText = was.current.css; holeRef.current?.move({ zoom: 0.92, roll: -0.16, flare: 0 }) }
    was.current = { css: null, zoom: 0.92 }; for (const e of pulled.current) e.classList.remove('pulled', 'sucked'); pulled.current = []; root().inert = false
    // Back to the page the code was typed on.
    const b = back.current; back.current = null; if (b) { if (b.active) void openChat(b.active); useNexus.setState({ view: b.view }) } busy.current = false; setPhase('off'); setStep(0); setBye(null)
  }, [])
  /** Out of the same hole, buddy last. */
  const giveBack = useCallback(() => {
    dim.current?.leave()
    later(calm() ? 100 : 1900, () => {
      setPhase('back'); dim.current?.destroy(); dim.current = null
      later(calm() ? 100 : 1700, () => { const h = from.current; buddyRef.current?.eject(h.x, h.y, -480, -640); reset() })
    })
  }, [later, reset])

  useEffect(() => {
    let at = 0
    const key = (e: KeyboardEvent) => {
      if (busy.current) { if (e.key === 'Escape') { buddyRef.current?.eject(from.current.x, from.current.y, -300, -500); reset() } return }
      const k = e.key.toLowerCase(); at = k === CODE[at] ? at + 1 : k === CODE[0] ? (at === 2 ? 2 : 1) : 0
      if (at > 8) e.preventDefault() // the final B and A are the code, not a message
      if (at < CODE.length) return
      at = 0; busy.current = true; (document.activeElement as HTMLElement | null)?.blur(); setPhase('why')
      buddyRef.current?.say(TEXT[useNexus.getState().settings.language].why, 2.4)
    }
    addEventListener('keydown', key, true); return () => { removeEventListener('keydown', key, true); timers.current.forEach(clearTimeout) }
  }, [reset])

  // The hole lives on the home page: go there if it is not on screen, then let it take over.
  useEffect(() => {
    if (phase !== 'why') return
    let wait = 2300
    if (!holeAt().there) { const s = useNexus.getState(); back.current = { view: s.view, active: s.active }; useNexus.setState({ view: 'workspace', summon: true }); void openChat(null); wait = 3200 }
    later(wait, () => { from.current = holeAt(); setPhase('suck') })
  }, [phase, later])

  // The hole of the home page grows and takes everything: the buddy, the window, then the camera.
  useEffect(() => {
    if (phase !== 'suck' && phase !== 'back') return
    const c = document.querySelector<HTMLCanvasElement>('[data-hole]'); if (!c) { reset(); return }
    const h = from.current, out = phase === 'back', length = out ? 1700 : 3600
    if (!out) {
      const r = c.getBoundingClientRect(), side = Math.max(innerWidth, innerHeight) * 1.6
      was.current = { css: c.style.cssText, zoom: 0.92 * Math.min(r.width, r.height) / side }
      // The same canvas, made large enough to fill the window, around the same point.
      c.style.cssText = `position:fixed;left:${h.x - side / 2}px;top:${h.y - side / 2}px;width:${side}px;height:${side}px;max-width:none;z-index:50;pointer-events:none`
      pulled.current = around(c, root()).map(e => { const b = e.getBoundingClientRect(); e.style.transformOrigin = `${h.x - b.left}px ${h.y - b.top}px`; e.classList.add('pulled'); return e })
      root().inert = true
      later(600, () => { buddyRef.current?.swallow(h.x, h.y) }); later(1100, () => pulled.current.forEach(e => e.classList.add('sucked'))); later(calm() ? 200 : 3650, () => setPhase('there'))
    } else later(60, () => pulled.current.forEach(e => e.classList.remove('sucked')))
    let frame = 0; const born = performance.now(), from0 = was.current.zoom
    const live = (now: number) => {
      frame = requestAnimationFrame(live); let k = Math.min(1, (now - born) / length); if (out) k = 1 - k
      const grown = Math.min(1, k / 0.6), dive = Math.max(0, (k - 0.6) / 0.4)
      holeRef.current?.move({ zoom: from0 + (0.34 - from0) * grown * grown, roll: -0.16 - k * 2.4, flare: grown * 1.2 }); c.style.scale = String(1 + dive ** 3 * 3.5)
      veil.current!.style.opacity = String(Math.max(0, (k - 0.74) / 0.22))
    }
    frame = requestAnimationFrame(live)
    return () => cancelAnimationFrame(frame)
  }, [phase, later, reset])

  useEffect(() => {
    if (phase !== 'there' || dim.current) return
    let on = true
    import('../dimension.ts').then(m => m.openDimension(stage.current!, calm())).then(d => {
      if (!on || !busy.current) return d.destroy()
      dim.current = d; later(calm() ? 200 : 4700, () => setStep(1))
    }).catch(e => { console.error(e); reset() })
    return () => { on = false }
  }, [phase, later, reset])

  const line = bye ?? (step >= 1 ? T.lines[Math.min(step, T.lines.length) - 1]![1]! : '')
  const choosing = step >= T.lines.length && !bye
  useEffect(() => {
    if (phase !== 'there' || !line) return
    if (!bye) dim.current?.act(T.lines[Math.min(step, T.lines.length) - 1]![0] as KingAct)
    let n = 0; setSaid(''); const id = setInterval(() => { setSaid(line.slice(0, ++n)); if (n >= line.length) clearInterval(id) }, 28)
    const next = !bye && step < T.lines.length ? window.setTimeout(() => setStep(s => s + 1), 2200 + line.length * 45) : 0
    return () => { clearInterval(id); clearTimeout(next) }
  }, [line, phase]) // eslint-disable-line

  const leave = (text: string, act: KingAct, then: () => void) => { setBye(text); dim.current?.act(act); later(2600, then) }
  const open = (url: string) => window.open(url, '_blank', 'noopener')

  useEffect(() => {
    if (phase !== 'ghost') return
    const host = document.querySelector<HTMLElement>('.secret-ghost')!, draw = ghost(host), born = performance.now(); let frame = 0, done = false, opened = false
    const live = (now: number) => { frame = requestAnimationFrame(live); const v = (now - born) / 1000; draw(v)
      if (v > IN && !opened) { opened = true; open(PARANOIA) } // as the camera goes into the eye
      if (v > LASTS && !done) { done = true; setPhase('there'); later(300, giveBack) } }
    frame = requestAnimationFrame(live); return () => cancelAnimationFrame(frame)
  }, [phase, later, giveBack])

  if (phase === 'off' || phase === 'why') return null
  const inside = phase === 'there' || phase === 'ghost'
  return createPortal(<div className="secret" role="dialog" aria-label="NEXUS" data-phase={phase}>
    <div ref={veil} className="secret-veil" style={inside ? { opacity: 0 } : undefined} />
    {inside && <>
      <canvas ref={stage} className="secret-stage" aria-label="King" />
      {line && <div key={line} className="secret-say" onClick={() => !bye && setStep(s => Math.min(T.lines.length, s + 1))}>
        <p aria-live="polite">{said}<span aria-hidden className="opacity-0">{line.slice(said.length)}</span></p>
        {!bye && step < T.lines.length && <small>{T.skip}</small>}
      </div>}
      {choosing && <div className="secret-choices">
        <button type="button" className="crystal" onClick={() => { void attempt(api.openCrystal()); leave(T.off, 'cheer', giveBack) }}><b>{T.crystal[0]}</b><span>{T.crystal[1]}</span></button>
        <button type="button" className="paranoia" onClick={() => { setBye(T.off); later(1400, () => setPhase('ghost')) }}><b>{T.paranoia[0]}</b><span>{T.paranoia[1]}</span></button>
        <button type="button" onClick={() => leave(T.nul, 'sigh', giveBack)}><b>{T.back[0]}</b><span>{T.back[1]}</span></button>
      </div>}
    </>}
    {phase === 'ghost' && <div className="secret-ghost" />}
  </div>, document.body)
}
