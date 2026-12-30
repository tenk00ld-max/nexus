import { Pipette } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { fromHex, harmony, toHex, type Hsv } from '../color.ts'
import { useT, type Key } from '../i18n.ts'
import { useNexus } from '../store.ts'
import { Button, Icon } from './ui.tsx'

const SIZE = 216, KINDS = ['near', 'opposite', 'triad', 'shades'] as const
const recent = (): string[] => { try { return JSON.parse(localStorage.colors ?? '[]') } catch { return [] } }
declare global { interface Window { EyeDropper?: new () => { open(): Promise<{ sRGBHex: string }> } } }

/** The wheel: turn for the hue, move outwards for a stronger colour. Drag, arrow keys, or a code typed by hand. */
export function ColorWheel({ onPick }: { onPick: (text: string) => void }) {
  const t = useT(), accent = useNexus(s => s.settings.theme.colors.accent), wheel = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null)
  const [c, setC] = useState<Hsv>(() => fromHex(recent()[0] ?? accent) ?? { h: 24, s: 0.8, v: 1 }), hex = toHex(c), [typed, setTyped] = useState<string | null>(null), [kind, setKind] = useState<(typeof KINDS)[number]>('near'), set = harmony(c, kind)
  useEffect(() => {
    const e = wheel.current!, k = Math.min(2, devicePixelRatio || 1), n = Math.round(SIZE * k), g = e.getContext('2d')!; e.width = e.height = n
    const img = g.createImageData(n, n), mid = n / 2
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const dx = x + 0.5 - mid, dy = y + 0.5 - mid, r = Math.hypot(dx, dy) / mid, i = (y * n + x) * 4; if (r > 1.01) continue
      const h = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360, s = Math.min(1, r), f = (m: number) => { const q = (m + h / 60) % 6; return 255 * (1 - s * Math.max(0, Math.min(q, 4 - q, 1))) }
      img.data[i] = f(5); img.data[i + 1] = f(3); img.data[i + 2] = f(1); img.data[i + 3] = 255 * Math.max(0, Math.min(1, (1.005 - r) * mid))
    }
    g.putImageData(img, 0, 0); box.current!.focus()
  }, [])
  const aim = (e: PointerEvent) => { const r = box.current!.getBoundingClientRect(), dx = e.clientX - r.left - r.width / 2, dy = e.clientY - r.top - r.height / 2; setTyped(null); setC({ ...c, h: ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360, s: Math.min(1, Math.hypot(dx, dy) / (r.width / 2)) }) }
  const give = (text: string) => { localStorage.colors = JSON.stringify([hex, ...recent().filter(x => x !== hex)].slice(0, 8)); onPick(text) }
  const keys = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 10 : 2, d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step / 100], ArrowDown: [0, -step / 100] }[e.key]
    if (d) { e.preventDefault(); setTyped(null); setC({ ...c, h: (c.h + d[0]! + 360) % 360, s: Math.max(0, Math.min(1, c.s + d[1]!)) }) } else if (e.key === 'Enter') { e.preventDefault(); give(hex) }
  }
  const angle = (c.h * Math.PI) / 180, Dot = ({ x }: { x: string }) => <button type="button" title={x} aria-label={x} onClick={() => { setTyped(null); setC(fromHex(x)!) }} className={`h-7 flex-1 rounded-md transition-transform hover:scale-110 ${x === hex ? 'ring-2 ring-text' : ''}`} style={{ background: x }} />
  return <div className="w-68 space-y-3 p-4" role="group" aria-label={t('wheel')}>
    <div ref={box} tabIndex={0} role="slider" aria-label={t('wheel')} aria-valuetext={hex} aria-valuenow={Math.round(c.h)} aria-valuemin={0} aria-valuemax={360} onKeyDown={keys} onDoubleClick={() => give(hex)}
      onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); aim(e) }} onPointerMove={e => { if (e.buttons) aim(e) }} className="wheel relative mx-auto cursor-crosshair touch-none rounded-full" style={{ width: SIZE, height: SIZE, '--now': hex } as React.CSSProperties}>
      <canvas ref={wheel} className="size-full rounded-full" /><span aria-hidden className="pointer-events-none absolute inset-0 rounded-full bg-black" style={{ opacity: 1 - c.v }} />
      <span aria-hidden className="pointer-events-none absolute size-5 -translate-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_#000a,0_2px_8px_#0008]" style={{ background: hex, left: `${50 + Math.cos(angle) * c.s * 50}%`, top: `${50 + Math.sin(angle) * c.s * 50}%` }} />
    </div>
    <input type="range" aria-label={t('brightness')} min={0} max={100} value={Math.round(c.v * 100)} onChange={e => { setTyped(null); setC({ ...c, v: Number(e.target.value) / 100 }) }} style={{ '--fill': `${c.v * 100}%`, '--accent': hex } as React.CSSProperties} className="w-full" />
    <div className="flex items-center gap-2"><span className="size-9 shrink-0 rounded-ctl border border-line" style={{ background: hex }} />
      <input aria-label={t('hex')} value={typed ?? hex} maxLength={7} spellCheck={false} onChange={e => { setTyped(e.target.value); const x = fromHex(e.target.value); if (x) setC(x) }} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); give(hex) } }} className="field min-w-0 flex-1 font-mono" />
      {window.EyeDropper && <Icon label={t('eyedropper')} onClick={() => { new window.EyeDropper!().open().then(r => { setTyped(null); setC(fromHex(r.sRGBHex)!) }, () => {}) }}><Pipette size={16} /></Icon>}</div>
    <div className="space-y-1.5"><div className="flex gap-1 text-[0.8rem]">{KINDS.map(k => <button key={k} type="button" aria-pressed={k === kind} onClick={() => setKind(k)} className={`flex-1 rounded-md px-1 py-0.5 ${k === kind ? 'bg-text/10 text-text' : 'text-muted hover:text-text'}`}>{t(`h.${k}` as Key)}</button>)}</div><div className="flex gap-1.5">{set.map((x, i) => <Dot key={i} x={x} />)}</div></div>
    {recent().length > 0 && <div className="flex gap-1.5" aria-label={t('recent')}>{recent().map(x => <button key={x} type="button" aria-label={x} title={x} onClick={() => { setTyped(null); setC(fromHex(x)!) }} className="size-4 rounded-full border border-line" style={{ background: x }} />)}</div>}
    <div className="flex gap-2"><Button kind="main" className="flex-1" onClick={() => give(hex)}>{t('insert')} {hex}</Button><Button onClick={() => give(set.join(' '))}>{t('insertSet')}</Button></div>
  </div>
}
