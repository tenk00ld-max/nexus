import { Mic as MicIcon } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useT } from '../i18n.ts'
import { fail } from '../store.ts'

const RATE = 16_000
interface Ear { stop(): void }
/** Listens, and cuts what it hears at the pauses, so the text comes while you talk. */
export async function listen(on: { sound(s: Float32Array): void; loud(v: number): void }): Promise<Ear> {
  let stream: MediaStream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }) } catch { throw new Error('no-mic') }
  const ctx = new AudioContext({ sampleRate: RATE }), from = ctx.createMediaStreamSource(stream), cut = ctx.createScriptProcessor(2048, 1, 1), mute = ctx.createGain(); mute.gain.value = 0; from.connect(cut); cut.connect(mute); mute.connect(ctx.destination)
  let parts: Float32Array[] = [], spoke = 0, quiet = 0, floor = 0.01
  const flush = () => { const n = parts.reduce((k, p) => k + p.length, 0), all = new Float32Array(n); let at = 0; for (const p of parts) { all.set(p, at); at += p.length } parts = []; const said = spoke; spoke = quiet = 0; if (said > 0.2) on.sound(all) }
  cut.onaudioprocess = e => {
    const x = e.inputBuffer.getChannelData(0).slice(), dt = x.length / RATE, loud = Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length); floor = Math.min(0.03, loud < floor ? floor * 0.8 + loud * 0.2 : floor * 1.004); on.loud(Math.min(1, loud * 9))
    const voice = loud > Math.max(0.006, floor * 2.4); if (voice) { spoke += dt; quiet = 0 } else quiet += dt
    parts.push(x); if (!spoke && parts.length > 4) parts.shift() // silence before the first word is not kept
    const long = parts.length * dt; if (spoke && (quiet > 0.7 && long > 2.2 || long > 27)) flush()
  }
  return { stop() { cut.onaudioprocess = null; flush(); for (const t of stream.getTracks()) t.stop(); void ctx.close() } }
}
/** Speak instead of typing. */
export function Mic({ write, put, disabled }: { write: (s: Float32Array) => Promise<string>; put: (text: string) => void; disabled?: boolean }) {
  const t = useT(), [state, setState] = useState<'off' | 'on' | 'busy'>('off'), ear = useRef<Ear | null>(null), work = useRef(Promise.resolve()), halo = useRef<HTMLSpanElement>(null), latest = useRef({ write, put }); latest.current = { write, put }
  const stop = () => { if (!ear.current) return; ear.current.stop(); ear.current = null; setState('busy'); void work.current.then(() => setState(s => s === 'busy' ? 'off' : s)) }
  const start = async () => {
    setState('on'); void latest.current.write(new Float32Array(0)).catch(() => {}) // wakes the engine while the first words are said
    try { ear.current = await listen({ loud: v => { if (halo.current) halo.current.style.scale = String(1 + v * 0.9) }, sound: s => { work.current = work.current.then(async () => { try { const text = await latest.current.write(s); if (text) latest.current.put(text) } catch (e) { fail(e) } }) } }) } catch (e) { setState('off'); fail(e) }
  }
  const press = () => state === 'on' ? stop() : state === 'off' && !disabled ? void start() : undefined, now = useRef(press); now.current = press
  useEffect(() => { const f = () => now.current(); addEventListener('nexus:dictate', f); return () => { removeEventListener('nexus:dictate', f); ear.current?.stop(); ear.current = null } }, [])
  const label = t(state === 'on' ? 'dictateStop' : state === 'busy' ? 'dictateBusy' : 'dictate')
  return <button type="button" aria-label={label} title={label} aria-pressed={state === 'on'} disabled={disabled || state === 'busy'} onClick={press} style={{ '--i': 0 } as CSSProperties} className={`press relative grid size-9 shrink-0 place-items-center rounded-full ${state === 'on' ? 'bg-accent text-on-accent' : 'text-muted hover:bg-text/7 hover:text-text'}`}>{state === 'on' && <span ref={halo} aria-hidden className="absolute inset-0 -z-1 rounded-full bg-accent/35 transition-[scale] duration-100" />}{state === 'busy' ? <span aria-hidden className="hearing"><i /><i /><i /></span> : <MicIcon size={18} />}</button>
}
