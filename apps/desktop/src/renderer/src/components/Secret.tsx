import { mountBlackHole } from '@nexus/blackhole'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Dimension, KingAct } from '../dimension.ts'
import { ghost, LASTS } from '../paranoia.ts'
import { buddyRef, holeAt } from '../secret.ts'
import { useNexus } from '../store.ts'

const CODE = ['arrowup', 'arrowup', 'arrowdown', 'arrowdown', 'arrowleft', 'arrowright', 'arrowleft', 'arrowright', 'b', 'a']
const CRYSTAL = 'http://127.0.0.1:8765/index.html#accueil', PARANOIA = 'https://paranoiastudio.fr/'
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
type Phase = 'off' | 'why' | 'suck' | 'there' | 'ghost' | 'back'

export function Secret() {
  const lang = useNexus(s => s.settings.language), T = TEXT[lang], [phase, setPhase] = useState<Phase>('off'), [step, setStep] = useState(0), [said, setSaid] = useState(''), [bye, setBye] = useState<string | null>(null)
  const hole = useRef<HTMLCanvasElement>(null), stage = useRef<HTMLCanvasElement>(null), veil = useRef<HTMLDivElement>(null), dim = useRef<Dimension | null>(null), from = useRef(holeAt()), timers = useRef<number[]>([]), busy = useRef(false)
  const later = useCallback((ms: number, f: () => void) => { timers.current.push(window.setTimeout(f, ms)) }, [])
  const root = () => document.getElementById('root')!
  const calm = () => !useNexus.getState().settings.theme.animations || matchMedia('(prefers-reduced-motion: reduce)').matches

  const reset = useCallback(() => {
    timers.current.forEach(clearTimeout); timers.current = []; dim.current?.destroy(); dim.current = null
    root().classList.remove('sucked'); root().inert = false; busy.current = false; setPhase('off'); setStep(0); setBye(null)
  }, [])
  /** Out of the same hole, buddy last. */
  const giveBack = useCallback(() => {
    dim.current?.leave()
    later(calm() ? 100 : 1900, () => {
      setPhase('back'); dim.current?.destroy(); dim.current = null; root().classList.remove('sucked')
      later(calm() ? 100 : 1700, () => { const h = from.current; buddyRef.current?.eject(h.x, h.y, -480, -640); reset() })
    })
  }, [later, reset])

  useEffect(() => {
    let at = 0
    const key = (e: KeyboardEvent) => {
      if (busy.current) { if (e.key === 'Escape') { buddyRef.current?.eject(from.current.x, from.current.y, -300, -500); reset() } return }
      const k = e.key.toLowerCase(); at = k === CODE[at] ? at + 1 : k === CODE[0] ? (at === 2 ? 2 : 1) : 0
      if (at < CODE.length) return
      at = 0; busy.current = true; (document.activeElement as HTMLElement | null)?.blur(); setPhase('why')
      buddyRef.current?.say(TEXT[useNexus.getState().settings.language].why, 2.4)
    }
    addEventListener('keydown', key, true); return () => { removeEventListener('keydown', key, true); timers.current.forEach(clearTimeout) }
  }, [reset])

  useEffect(() => { if (phase === 'why') later(2300, () => { from.current = holeAt(); setPhase('suck') }) }, [phase, later])

  // The hole grows and takes everything: the buddy, the window, then the camera.
  useEffect(() => {
    if (phase !== 'suck' && phase !== 'back') return
    const c = hole.current!, h = from.current, { theme } = useNexus.getState().settings, out = phase === 'back'
    const bh = mountBlackHole(c, { accent: theme.colors.accent, glow: theme.colors.glow, animate: true, maxPixels: 1_600_000, zoom: out ? 0.3 : 0.03 })
    let frame = 0; const born = performance.now(), length = out ? 1700 : 3600, side = Math.max(innerWidth, innerHeight) * 1.5
    c.style.width = c.style.height = `${side}px`; c.style.left = `${h.x - side / 2}px`; c.style.top = `${h.y - side / 2}px`
    const live = (now: number) => {
      frame = requestAnimationFrame(live); let k = Math.min(1, (now - born) / length); if (out) k = 1 - k
      const grown = Math.min(1, k / 0.6), dive = Math.max(0, (k - 0.6) / 0.4)
      bh.move({ zoom: 0.03 + 0.27 * grown * grown, roll: -0.16 - k * 2.4, flare: grown * 1.2 }); c.style.scale = String(1 + dive ** 3 * 4)
      veil.current!.style.opacity = String(Math.max(0, (k - 0.74) / 0.22))
    }
    frame = requestAnimationFrame(live)
    if (!out) {
      const r = root(); r.style.transformOrigin = `${h.x}px ${h.y}px`; r.inert = true
      later(600, () => { buddyRef.current?.swallow(h.x, h.y) }); later(1100, () => r.classList.add('sucked')); later(calm() ? 200 : 3650, () => setPhase('there'))
    }
    return () => { cancelAnimationFrame(frame); bh.destroy() }
  }, [phase, later])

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
    const host = document.querySelector<HTMLElement>('.secret-ghost')!, draw = ghost(host), born = performance.now(); let frame = 0, done = false
    const live = (now: number) => { frame = requestAnimationFrame(live); const v = (now - born) / 1000; draw(v); if (v > LASTS && !done) { done = true; open(PARANOIA); setPhase('there'); later(300, giveBack) } }
    frame = requestAnimationFrame(live); return () => cancelAnimationFrame(frame)
  }, [phase, later, giveBack])

  if (phase === 'off' || phase === 'why') return null
  const inside = phase === 'there' || phase === 'ghost'
  return createPortal(<div className="secret" role="dialog" aria-label="NEXUS" data-phase={phase}>
    {!inside && <canvas ref={hole} aria-hidden />}
    <div ref={veil} className="secret-veil" style={inside ? { opacity: 0 } : undefined} />
    {inside && <>
      <canvas ref={stage} className="secret-stage" aria-label="King" />
      {line && <div key={line} className="secret-say" onClick={() => !bye && setStep(s => Math.min(T.lines.length, s + 1))}>
        <p aria-live="polite">{said}<span aria-hidden className="opacity-0">{line.slice(said.length)}</span></p>
        {!bye && step < T.lines.length && <small>{T.skip}</small>}
      </div>}
      {choosing && <div className="secret-choices">
        <button type="button" className="crystal" onClick={() => { open(CRYSTAL); leave(T.off, 'cheer', giveBack) }}><b>{T.crystal[0]}</b><span>{T.crystal[1]}</span></button>
        <button type="button" className="paranoia" onClick={() => { setBye(T.off); later(1400, () => setPhase('ghost')) }}><b>{T.paranoia[0]}</b><span>{T.paranoia[1]}</span></button>
        <button type="button" onClick={() => leave(T.nul, 'sigh', giveBack)}><b>{T.back[0]}</b><span>{T.back[1]}</span></button>
      </div>}
    </>}
    {phase === 'ghost' && <div className="secret-ghost" />}
  </div>, document.body)
}
