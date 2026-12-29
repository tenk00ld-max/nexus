import { mountBlackHole } from '@nexus/blackhole'

/** The hole follows the page: every section says where it wants it. It eats what drifts by, then spits it back. */
export interface Space { /** Centre and shadow radius in window pixels. */ hole: { x: number; y: number; r: number }; flare(n: number): void; calm: boolean; ok: boolean }
type Spot = [x: number, y: number, zoom: number, light: number]
type Kind = 'chat' | 'code' | 'note' | 'star' | 'spark'
interface Thing { kind: Kind; x: number; y: number; vx: number; vy: number; size: number; angle: number; spin: number; heat: number; age: number; spat: boolean }

const mix = (a: number, b: number, k: number) => a + (b - a) * k, clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (x: number) => { const k = clamp(x); return k * k * (3 - 2 * k) }

export function startSpace(): Space {
  const canvas = document.getElementById('hole') as HTMLCanvasElement, dust = document.getElementById('dust') as HTMLCanvasElement, g = dust.getContext('2d')!
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, narrow = matchMedia('(max-width: 859px)')
  const hole = mountBlackHole(canvas, { center: [0.66, 0.6], zoom: 1, stars: 0.8, pointer: true, maxPixels: 1_000_000 })
  const at = { x: innerWidth * 0.66, y: innerHeight * 0.4, r: 100 }; let flare = 0, spot: Spot | null = null
  const space: Space = { hole: at, flare: n => { flare = Math.min(1.6, flare + n) }, calm, ok: hole.ok }
  document.body.classList.toggle('no-webgl', !hole.ok); document.body.classList.toggle('calm', calm)

  // Where the hole goes
  const stops = [...document.querySelectorAll<HTMLElement>('[data-hole]')].map(el => { const [big, small] = el.dataset.hole!.split(';'), read = (s: string) => s.split(',').map(Number) as Spot; return { el, big: read(big!), small: small ? read(small) : null } })
  const wanted = (): Spot => {
    const mid = innerHeight / 2, all = stops.map(s => { const b = s.el.getBoundingClientRect(), v = narrow.matches ? s.small ?? [s.big[0], s.big[1], s.big[2] * 0.85, s.big[3] * 0.5] as Spot : s.big; return { top: b.top, end: b.bottom, v } })
    let i = all.findIndex(s => mid < s.end); if (i < 0) i = all.length - 1
    // It rests inside a section and travels around the borders, half a window long.
    const s = all[i]!, reach = innerHeight * 0.55, next = all[i + 1], before = all[i - 1]; let other = s, k = 0
    if (next && s.end - mid < reach / 2) { other = next; k = 0.5 - (s.end - mid) / reach } else if (before && mid - s.top < reach / 2) { other = before; k = 0.5 - (mid - s.top) / reach }
    k = smooth(k); const out = s.v.map((v, j) => mix(v, other.v[j]!, k)) as Spot
    const foot = all.at(-1)!; if (foot.top < innerHeight) { const f = smooth((innerHeight - foot.top) / Math.min(innerHeight * 0.5, foot.end - foot.top)); return out.map((v, j) => mix(v, foot.v[j]!, f)) as Spot }
    return out
  }
  const place = (dt: number) => {
    const w = wanted(), k = spot && !calm ? 1 - Math.exp(-dt * 5) : 1, was = spot?.[0] ?? w[0]; spot = spot ? spot.map((v, i) => mix(v, w[i]!, k)) as Spot : w
    flare *= Math.exp(-dt * 2.4); const min = Math.min(innerWidth, innerHeight); at.x = spot[0] * innerWidth; at.y = (1 - spot[1]) * innerHeight; at.r = 0.206 * min * spot[2]
    hole.move({ center: [spot[0], spot[1]], zoom: spot[2] * (1 + flare * 0.04), flare, roll: -0.16 - clamp((spot[0] - was) * 14, -0.25, 0.25) }); canvas.style.opacity = String(spot[3])
  }

  // What drifts by
  const things: Thing[] = [], rand = (a: number, b: number) => a + Math.random() * (b - a), KINDS: Kind[] = ['chat', 'chat', 'code', 'note', 'star', 'star']
  let eaten = 0, due = 0, erupt = 0
  const drop = (x: number, y: number, kind = KINDS[Math.floor(Math.random() * KINDS.length)]!) => {
    const dx = at.x - x, dy = at.y - y, d = Math.hypot(dx, dy) || 1, v = Math.sqrt(pull() / d) * rand(0.45, 0.72) // slower than an orbit: it will fall in
    things.push({ kind, x, y, vx: -dy / d * v, vy: dx / d * v, size: kind === 'star' ? rand(4, 7) : rand(20, 32), angle: rand(0, 6), spin: rand(-1.2, 1.2), heat: 0, age: 0, spat: false })
  }
  const pull = () => at.r * 52000
  const spit = (n: number) => {
    space.flare(1.1); const way = rand(-Math.PI, 0)
    for (let i = 0; i < n; i++) { const a = way + (i % 2 ? Math.PI : 0) + rand(-0.4, 0.4), v = rand(560, 1050) + Math.sqrt(at.r) * 22, spark = i > n * 0.35; things.push({ kind: spark ? 'spark' : KINDS[i % KINDS.length]!, x: at.x + Math.cos(a) * at.r * 1.15, y: at.y + Math.sin(a) * at.r * 1.15, vx: Math.cos(a) * v, vy: Math.sin(a) * v, size: spark ? rand(1.5, 3.5) : rand(20, 32), angle: a, spin: rand(-3, 3), heat: 1, age: 0, spat: true }) }
  }
  const shape = (t: Thing) => {
    const s = t.size, h = t.heat, tone = (r: number, v: number, b: number) => `rgb(${mix(r, 255, h)} ${mix(v, 150, h)} ${mix(b, 61, h)})`
    if (t.kind === 'star' || t.kind === 'spark') { g.fillStyle = tone(245, 245, 245); g.beginPath(); g.arc(0, 0, t.kind === 'star' ? s / 3 : s, 0, 7); g.fill(); return }
    const w = t.kind === 'note' ? s : s * 1.5; g.fillStyle = tone(34, 34, 34); g.strokeStyle = tone(110, 110, 110); g.lineWidth = 1.2; g.beginPath(); g.roundRect(-w / 2, -s / 2, w, s, t.kind === 'chat' ? s * 0.42 : s * 0.14); g.fill(); g.stroke()
    const line = (y: number, x: number, l: number, c: string) => { g.fillStyle = c; g.fillRect(-w / 2 + w * x, y * s, w * l, s * 0.09) }, white = tone(200, 200, 200), orange = tone(255, 118, 40)
    if (t.kind === 'chat') { line(-0.14, 0.2, 0.6, white); line(0.1, 0.2, 0.36, white) } else if (t.kind === 'code') { line(-0.26, 0.12, 0.34, orange); line(-0.05, 0.24, 0.5, white); line(0.16, 0.24, 0.3, orange) } else { line(-0.24, 0.16, 0.68, orange); line(-0.02, 0.16, 0.68, white); line(0.2, 0.16, 0.4, white) }
  }
  const drift = (dt: number) => {
    const w = innerWidth, h = innerHeight, k = Math.min(1.5, devicePixelRatio || 1); if (dust.width !== Math.round(w * k) || dust.height !== Math.round(h * k)) { dust.width = Math.round(w * k); dust.height = Math.round(h * k) }
    g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, h); g.globalAlpha = 1
    if ((due -= dt) < 0 && things.filter(t => t.kind !== 'spark').length < (narrow.matches ? 6 : 12)) { due = rand(0.5, 1.3); const a = rand(0, 7), d = Math.max(at.r * 3.2, Math.min(w, h) * rand(0.45, 0.7)); drop(at.x + Math.cos(a) * d, at.y + Math.sin(a) * d) }
    if (eaten >= 7) { eaten = 0; erupt = 0.7 } if (erupt > 0) { flare = Math.max(flare, (0.7 - erupt) * 0.9); if ((erupt -= dt) <= 0) spit(narrow.matches ? 26 : 44) }
    for (let i = things.length; i--;) {
      const t = things[i]!, dx = at.x - t.x, dy = at.y - t.y, d = Math.hypot(dx, dy) || 1, near = d / at.r; t.age += dt
      const a = t.spat && t.age < 0.9 ? 0 : Math.min(9000, pull() / (d * d)); t.vx += dx / d * a * dt; t.vy += dy / d * a * dt
      const drag = t.spat && t.age < 1.4 ? 2.1 : near < 3 ? 0.5 : 0.08; t.vx *= 1 - drag * dt; t.vy *= 1 - drag * dt; t.x += t.vx * dt; t.y += t.vy * dt; t.angle += t.spin * dt
      const tide = clamp((3.2 - near) / 2.1), falling = t.spat && t.age < 1.2 ? 0 : tide; t.heat = Math.max(t.spat ? clamp(1 - t.age / 1.5) : 0, falling * falling)
      if (near < 1.02 && !(t.spat && t.age < 0.5)) { things.splice(i, 1); if (t.kind !== 'spark') { eaten++; space.flare(0.16) } continue }
      if (t.age > 26 || (t.kind === 'spark' && t.age > 1.7) || d > Math.max(w, h) * 1.3) { things.splice(i, 1); continue }
      const speed = Math.hypot(t.vx, t.vy), out = t.kind === 'spark' ? clamp(1.7 - t.age) : clamp(t.age * 1.5) * clamp(26 - t.age) * (0.55 + 0.45 * t.heat) * clamp(1.75 - near / 4, 0.3, 1); g.save(); g.globalAlpha = out * (spot?.[3] ?? 1); g.translate(t.x, t.y)
      // Tides: pulled long towards the hole, squeezed on the sides.
      const along = t.kind === 'spark' ? Math.atan2(t.vy, t.vx) : Math.atan2(dy, dx), long = t.kind === 'spark' ? 1 + speed / 110 : 1 + falling * falling * 2.6; g.rotate(along); g.scale(long, 1 / Math.sqrt(long)); if (t.kind !== 'spark') { g.rotate(t.angle * (1 - falling)); const s = 1 - falling * 0.45; g.scale(s, s) } shape(t); g.restore()
    }
  }

  // The scene where scattered windows are swallowed and NEXUS comes out
  const about = document.getElementById('about')!, stage = about.querySelector<HTMLElement>('.stage')!, intro = about.querySelector<HTMLElement>('.intro')!, figure = about.querySelector('figure')!, debris = [...about.querySelectorAll<HTMLElement>('.debris')]
  let burst = false
  const scene = () => {
    const b = about.getBoundingClientRect(); if (b.bottom < -50 || b.top > innerHeight) return
    const p = clamp(-b.top / (b.height - innerHeight)), enter = clamp(1 - b.top / innerHeight), box = stage.getBoundingClientRect(), hx = at.x - box.left, hy = at.y - box.top
    debris.forEach((el, i) => {
      const a0 = i / debris.length * Math.PI * 2 + 0.5, far = Math.max(at.r * 2.6, Math.min(innerWidth * 0.27, 760)), f = clamp((p * 1.9 - 0.06 - i * 0.075) / 0.62), fall = f * f * f, d = mix(far * (0.82 + (i * 37 % 10) / 28), 0, fall), a = a0 + performance.now() / 22000 + fall * 5.5
      const x = hx + Math.cos(a) * d * (narrow.matches ? 0.85 : 1), y = hy + Math.sin(a) * d * 0.74, tide = smooth((f - 0.55) / 0.45), dir = Math.atan2(hy - y, hx - x)
      el.style.opacity = String(clamp(enter * 2 - 0.9) * clamp((1 - f) * 9)); el.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%) rotate(${dir * tide}rad) scale(${(1 - fall) * (1 + tide * 1.5)},${(1 - fall) * (1 - tide * 0.55)}) rotate(${(i % 2 ? 1 : -1) * (3 + fall * 25)}deg)`
    })
    const out = smooth((p - 0.6) / 0.24); if (out > 0.02 && !burst) { burst = true; spit(40) } if (out === 0) burst = false
    intro.style.opacity = String(clamp(1 - (p - 0.5) * 9)); intro.style.visibility = p > 0.62 ? 'hidden' : ''
    const fb = { x: box.width / 2, y: figure.offsetTop + figure.offsetHeight / 2 }; figure.style.opacity = String(clamp(out * 4)); figure.style.transform = `translate(${(hx - fb.x) * (1 - out)}px,${(hy - fb.y) * (1 - out)}px) scale(${mix(0.03, 1, out)}) rotate(${(1 - out) * -14}deg)`
  }

  // Pictures of the features are thrown out of the hole the first time they are seen.
  const thrown = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return; thrown.unobserve(e.target); const el = e.target as HTMLElement, b = el.getBoundingClientRect(), x = at.x - b.left - b.width / 2, y = at.y - b.top - b.height / 2; space.flare(0.8)
    el.style.visibility = ''; el.animate([{ transform: `translate(${x}px,${y}px) scale(0.02,0.1) rotate(-40deg)`, opacity: 0, filter: 'brightness(3) saturate(2)' }, { opacity: 1, offset: 0.12 }, { transform: `translate(${x * 0.12}px,${y * 0.12 - 30}px) scale(1.03) rotate(2deg)`, filter: 'brightness(1.2)', offset: 0.68 }, { transform: 'none', filter: 'none' }], { duration: 1150, easing: 'cubic-bezier(0.16, 0.8, 0.3, 1)' })
  }), { threshold: 0.25 })

  if (calm) { const still = () => place(0); addEventListener('scroll', still, { passive: true }); addEventListener('resize', still); still(); return space }
  if (hole.ok) document.querySelectorAll<HTMLElement>('.feature .visual').forEach(el => { if (el.getBoundingClientRect().top > innerHeight) { el.style.visibility = 'hidden'; thrown.observe(el) } })
  // Clicking empty space feeds the hole.
  document.addEventListener('click', e => { if (!(e.target as Element).closest('a, button, input, textarea, label, summary, pre, img, .demo, .download')) for (let i = 0; i < 3; i++) drop(e.clientX + rand(-20, 20), e.clientY + rand(-20, 20)) })
  let last = performance.now(); const loop = (now: number) => { requestAnimationFrame(loop); const dt = Math.min(0.05, (now - last) / 1000); last = now; place(dt); if (hole.ok) drift(dt); scene() }; requestAnimationFrame(loop)
  return space
}
