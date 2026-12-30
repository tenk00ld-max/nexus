/** Hue 0 to 360, saturation and brightness 0 to 1. */
export interface Hsv { h: number; s: number; v: number }
export function toHex({ h, s, v }: Hsv): string {
  const f = (n: number) => { const k = (n + h / 60) % 6; return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255).toString(16).padStart(2, '0') }
  return `#${f(5)}${f(3)}${f(1)}`.toUpperCase()
}
export function fromHex(hex: string): Hsv | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim())?.[1]; if (!m) return null
  const [r, g, b] = (m.length === 3 ? [...m].map(c => c + c) : m.match(/../g)!).map(x => parseInt(x, 16) / 255) as [number, number, number]
  const v = Math.max(r, g, b), d = v - Math.min(r, g, b), h = !d ? 0 : v === r ? ((g - b) / d + 6) % 6 : v === g ? (b - r) / d + 2 : (r - g) / d + 4
  return { h: h * 60, s: v ? d / v : 0, v }
}
/** Five colours that go together, the chosen one in the middle. */
export function harmony(c: Hsv, kind: 'near' | 'opposite' | 'triad' | 'shades'): string[] {
  const at = (dh: number, s = c.s, v = c.v) => toHex({ h: (c.h + dh + 360) % 360, s: Math.max(0, Math.min(1, s)), v: Math.max(0.06, Math.min(1, v)) })
  return kind === 'near' ? [at(-50), at(-25), at(0), at(25), at(50)] : kind === 'opposite' ? [at(0, c.s * 0.45, c.v + 0.2), at(0, c.s, c.v * 0.6), at(0), at(180), at(180, c.s * 0.5, c.v + 0.2)]
    : kind === 'triad' ? [at(120), at(120, c.s * 0.5, c.v + 0.15), at(0), at(240, c.s * 0.5, c.v + 0.15), at(240)] : [at(0, c.s * 0.25, c.v + 0.35), at(0, c.s * 0.6, c.v + 0.18), at(0), at(0, c.s, c.v * 0.65), at(0, c.s, c.v * 0.35)]
}
