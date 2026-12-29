import { AmbientLight, BoxGeometry, CanvasTexture, CircleGeometry, DirectionalLight, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, NearestFilter, PerspectiveCamera, Scene, SRGBColorSpace, WebGLRenderer, type BufferAttribute, type Object3D } from 'three'
import { JOINTS, pace, pose, type Act, type Joint } from './pose.ts'
import { faces, nexusSkin, PARTS, type Skin } from './skin.ts'

export { loadSkin, nexusSkin, type Skin } from './skin.ts'
/** What the AI is doing. `free` lets the buddy live its own life. */
export type Mood = 'free' | 'think' | 'write' | 'sleep' | 'happy' | 'sad'
/** A top edge to stand on, in window pixels. */
export interface Perch { left: number; right: number; y: number }
export interface BuddyOptions {
  parent?: HTMLElement; skin?: Skin | null
  /** On screen, in pixels. */
  height?: number
  /** Best place first. Read often, so the buddy follows when the page moves. */
  perches?: () => Perch[]
  /** False: the bottom of the window is only for landing, not for strolling. */
  floor?: boolean
  accent?: string; label?: string; calm?: boolean
  /** Seconds without news before it falls asleep. */
  sleepAfter?: number
}
export interface Buddy { mood(m: Mood): void; set(o: BuddyOptions): void; say(text: string, seconds?: number): void; launch(x: number, y: number, vx: number, vy: number): void; destroy(): void; readonly act: Act }

const GRAVITY = 2300, W = 2.7, H = 2.15 // canvas size, in buddy heights
const rand = (a: number, b: number) => a + Math.random() * (b - a)

function box(part: readonly number[], from: number, to: number, texture: CanvasTexture, layer: boolean) {
  const [u, v, w, , d] = part as [number, number, number, number, number], h = to - from, grow = layer ? 0.5 : 0
  const g = new BoxGeometry(w + grow, h + (layer ? 0.02 : 0) + (part[3] === 8 ? grow : 0), d + grow), f = faces([u, v, w, part[3]!, d]), uv = g.attributes.uv as BufferAttribute
  ;([f.left, f.right, f.top, f.bottom, f.front, f.back] as const).forEach(([x, y, fw, fh], i) => {
    const y0 = i === 2 || i === 3 ? y : y + from, y1 = i === 2 || i === 3 ? y + fh : y + to, e = 0.02
    const l = (x + e) / 64, r = (x + fw - e) / 64, t = 1 - (y0 + e) / 64, b = 1 - (y1 - e) / 64
    uv.setXY(i * 4, l, t); uv.setXY(i * 4 + 1, r, t); uv.setXY(i * 4 + 2, l, b); uv.setXY(i * 4 + 3, r, b)
  })
  return new Mesh(g, new MeshLambertMaterial({ map: texture, transparent: layer, alphaTest: 0.1 }))
}
function build({ image, slim }: Skin) {
  const map = new CanvasTexture(image); map.magFilter = map.minFilter = NearestFilter; map.generateMipmaps = false; map.colorSpace = SRGBColorSpace
  const root = new Group(), hips = new Group(), chest = new Group(), neck = new Group(), thin = (p: number[]) => slim ? [p[0]!, p[1]!, 3, 12, 4] : p
  root.add(hips); hips.add(chest); chest.add(neck); neck.position.y = 12
  for (const [p, l] of [[PARTS.head, false], [PARTS.hat, true]] as const) { const m = box(p, 0, 8, map, l); m.position.y = 4; if (l) m.scale.setScalar(1.06); neck.add(m) }
  for (const [p, l] of [[PARTS.body, false], [PARTS.jacket, true]] as const) { const m = box(p, 0, 12, map, l); m.position.y = 6; chest.add(m) }
  const limb = (parent: Group, x: number, y: number, top: number, base: number[], over: number[]) => {
    const upper = new Group(), lower = new Group(); upper.position.set(x, y, 0); lower.position.y = top - 6; parent.add(upper); upper.add(lower)
    for (const [p, l] of [[base, false], [over, true]] as const) { const a = box(p, 0, 6, map, l), b = box(p, 6, 12, map, l); a.position.y = top - 3; b.position.y = -3; b.scale.set(0.985, 1, 0.985); upper.add(a); lower.add(b) }
    return [upper, lower] as const
  }
  const side = slim ? 5.5 : 6
  const [ra, re] = limb(chest, -side, 10, 2, thin(PARTS.rightArm), thin(PARTS.rightSleeve)), [la, le] = limb(chest, side, 10, 2, thin(PARTS.leftArm), thin(PARTS.leftSleeve))
  const [rl, rk] = limb(hips, -2, 0, 0, PARTS.rightLeg, PARTS.rightPants), [ll, lk] = limb(hips, 2, 0, 0, PARTS.leftLeg, PARTS.leftPants)
  return { root, hips, chest, neck, ra, re, la, le, rl, rk, ll, lk }
}
type Rig = ReturnType<typeof build>
const free = (o: Object3D) => o.traverse(m => { if (m instanceof Mesh) { m.geometry.dispose(); const x = m.material as MeshLambertMaterial; x.map?.dispose(); x.dispose() } })

export function mountBuddy(options: BuddyOptions = {}): Buddy | null {
  let o = options, size = o.height ?? 104
  const wrap = document.createElement('div'), canvas = document.createElement('canvas'), hand = document.createElement('button'), bubble = document.createElement('div')
  wrap.style.cssText = 'position:fixed;left:0;top:0;z-index:40;pointer-events:none;will-change:transform'; canvas.style.cssText = 'display:block;width:100%;height:100%'
  hand.type = 'button'; hand.style.cssText = 'position:absolute;border:0;background:none;padding:0;pointer-events:auto;cursor:grab;touch-action:none;left:34%;width:32%;top:30%;height:48%'
  bubble.setAttribute('role', 'status'); bubble.style.cssText = 'position:absolute;left:50%;bottom:78%;transform:translate(-50%,6px) scale(.9);transform-origin:50% 100%;opacity:0;transition:opacity .25s,transform .35s cubic-bezier(.2,1.4,.4,1);width:max-content;max-width:210px;padding:.45em .8em;border-radius:12px;background:#F5F5F5;color:#101010;font-size:13px;line-height:1.35;text-align:center'
  wrap.append(canvas, hand, bubble)
  let renderer: WebGLRenderer; try { renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' }) } catch { return null }
  const scene = new Scene(), camera = new PerspectiveCamera(20, W / H, 10, 600), sun = new DirectionalLight('#FFF4E8', 2.5), rim = new DirectionalLight(o.accent ?? '#FF7628', 2.2)
  sun.position.set(-25, 45, 50); rim.position.set(35, 20, -35); scene.add(new AmbientLight('#FFFFFF', 1.5), sun, rim)
  const span = 32 * H, dist = span / 2 / Math.tan(Math.PI / 18); camera.position.set(0, span * 0.28, dist) // the floor sits at 22% of the canvas
  const shadow = new Mesh(new CircleGeometry(7, 24), new MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.4, depthWrite: false })); shadow.scale.y = 0.13; shadow.position.z = -6; scene.add(shadow)
  let rig: Rig = build(o.skin ?? nexusSkin()); scene.add(rig.root)

  // Props, in voxels like everything else.
  const lit = new MeshBasicMaterial({ color: o.accent ?? '#FF7628' }), pale = new MeshBasicMaterial({ color: '#F5F5F5' }), metal = new MeshLambertMaterial({ color: '#4A4A4A' })
  const cube = (m: MeshBasicMaterial | MeshLambertMaterial, w: number, h: number, d: number, x = 0, y = 0, z = 0) => { const c = new Mesh(new BoxGeometry(w, h, d), m); c.position.set(x, y, z); return c }
  const laptop = new Group(), lid = new Group(); lid.position.set(0, 0.3, 3); lid.rotation.x = 0.35; lid.add(cube(metal, 9, 6, 0.4, 0, 3, 0), cube(lit, 2, 0.5, 0.1, 0, 3.6, 0.25), cube(lit, 2, 0.5, 0.1, 0, 2.1, 0.25), cube(lit, 0.5, 1.2, 0.1, -1, 2.85, 0.25), cube(lit, 0.5, 1.2, 0.1, 1, 2.85, 0.25)); laptop.add(cube(metal, 9, 0.5, 6), lid); laptop.position.set(0, 2.6, 8.6)
  const thoughts = new Group(); for (let i = 0; i < 3; i++) thoughts.add(cube(i === 1 ? lit : pale, 1.7, 1.7, 1.7)); scene.add(thoughts)
  const dreams = new Group(); for (let i = 0; i < 3; i++) { const z = new Group(); z.add(cube(pale, 3, 0.8, 0.8, 0, 1.4), cube(pale, 0.9, 0.9, 0.8, 0.5, 0.5), cube(pale, 0.9, 0.9, 0.8, -0.5, -0.4), cube(pale, 3, 0.8, 0.8, 0, -1.3)); dreams.add(z) } scene.add(dreams)
  const sparks = Array.from({ length: 14 }, () => { const m = cube(Math.random() < 0.5 ? lit : pale, 1, 1, 1); m.visible = false; scene.add(m); return { m, v: [0, 0], life: 0 } })
  const burst = (n: number, y: number, power: number) => { for (const s of sparks.filter(s => s.life <= 0).slice(0, n)) { s.life = rand(0.4, 0.8); s.m.position.set(rand(-3, 3), y, rand(-2, 4)); s.v = [rand(-1, 1) * power, rand(0.4, 1.2) * power] } }

  const now = Object.fromEntries(JOINTS.map(j => [j, 0])) as Record<Joint, number>
  let act: Act = 'idle', since = 0, mood: Mood = 'free', moodAt = 0, x = innerWidth * 0.8, y = -60, vx = 0, vy = 0, grounded = false, tumble = 0
  let home: Perch | null = null, goal: number | null = null, hop: { perch: Perch; x: number; wait: number } | null = null, plan = 1.5, facing = 0, frame = 0, last = 0, awake = 0, laps = 0, dream = 0, think = 0
  let pointer: [number, number] | null = null, drag: { dx: number; dy: number; px: number; py: number; moved: boolean; at: number } | null = null, hush = 0
  const calm = () => o.calm || matchMedia('(prefers-reduced-motion: reduce)').matches
  const start = (a: Act) => { if (act !== a) { act = a; since = 0 } }
  const ground = (): Perch => ({ left: 0, right: innerWidth, y: innerHeight - 6 })
  const perches = () => { const m = size * 0.28; return [...(o.perches?.() ?? []), ground()].filter(p => p.y > size * 1.05 && p.y <= innerHeight - 4 && p.right - p.left > m * 3).map(p => ({ ...p, left: p.left + m, right: p.right - m })) }
  const under = (px: number, py: number) => perches().filter(p => px >= p.left - 12 && px <= p.right + 12 && p.y >= py - 4).sort((a, b) => a.y - b.y)[0] ?? perches().at(-1)!
  const same = (p: Perch) => perches().filter(q => Math.abs(q.left - p.left) < 90 && Math.abs(q.right - p.right) < 90).sort((a, b) => Math.abs(a.y - p.y) - Math.abs(b.y - p.y))[0]
  const jumpTo = (p: Perch, tx = rand(p.left, p.right)) => { hop = { perch: p, x: Math.max(p.left, Math.min(p.right, tx)), wait: 0.2 }; goal = null; start('crouch') }

  /** Its own ideas, when the AI has nothing to do. */
  const decide = () => {
    if (awake > (o.sleepAfter ?? 75)) { start('sleep'); plan = 1e9; return }
    const all = perches(), best = all[0]!, r = Math.random()
    if (o.floor === false && all.length > 1) all.pop()
    if (home && best.y !== home.y && !all.some(p => p.y === home!.y)) return jumpTo(best)
    if (all.length > 1 && r < 0.45) return jumpTo(all[Math.floor(Math.random() * all.length)]!)
    if (r < 0.62) { goal = home ? rand(home.left, home.right) : x; plan = 12; laps = Math.random() < 0.25 ? 1 : 0; return }
    const next: [Act, number][] = [['idle', rand(2, 4)], ['sit', rand(5, 9)], ['wave', 2.2], ['stretch', 2.4], ['dance', 4], ['idle', 2]]
    const [a, d] = next[Math.floor(Math.random() * next.length)]!; start(a); plan = d
  }
  const obey = () => {
    if (!grounded || drag || hop || calm()) return
    const best = perches()[0]!
    if (mood !== 'free' && mood !== 'sad' && home && Math.abs(best.y - home.y) > 6 && act !== 'sleep') return jumpTo(best, Math.max(best.left, Math.min(best.right, x)))
    goal = null
    if (mood === 'free') { if (['think', 'write', 'happy', 'sad', 'sleep'].includes(act)) start(act === 'sleep' ? 'stretch' : 'idle'); plan = act === 'stretch' ? 2.4 : rand(1, 2) }
    else start(mood)
  }

  const step = (dt: number) => {
    since += dt; awake += mood === 'free' && !drag ? dt : 0; if (mood !== 'free') awake = 0
    if ((mood === 'happy' || mood === 'sad') && (moodAt -= dt) <= 0) { mood = 'free'; obey() }
    if (hush > 0 && (hush -= dt) <= 0) { bubble.style.opacity = '0'; bubble.style.transform = 'translate(-50%,6px) scale(.9)' }
    if (drag) { start('held') } else if (!grounded) {
      vy += GRAVITY * dt; x += vx * dt; y += vy * dt; tumble += (0 - tumble) * Math.min(1, dt * 2.2); if (x < size * 0.3 || x > innerWidth - size * 0.3) { vx *= -0.45; x = Math.max(size * 0.3, Math.min(innerWidth - size * 0.3, x)) }
      if (vy > 0) { const p = hop?.perch && same(hop.perch) || under(x, y - vy * dt); if (y >= p.y) { y = p.y; home = p; grounded = true; tumble = 0; hop = null; if (vy > 500) burst(Math.min(9, vy / 130), 0.6, 26); vx = vy = 0; start('land'); plan = 0.45 } else if (act === 'air' && !hop) start('fall') }
    } else {
      const p = home && same(home); if (p) { home = p; y = p.y; x = Math.max(p.left, Math.min(p.right, x)) } else { grounded = false; home = null; hop = null; vy = 0; start('fall'); return }
      if (hop) { if ((hop.wait -= dt) <= 0) { const to = same(hop.perch) ?? hop.perch, rise = Math.max(50, y - to.y + 46); vy = -Math.sqrt(2 * GRAVITY * rise); const fly = -vy / GRAVITY + Math.sqrt(2 * Math.max(1, to.y - (y - rise)) / GRAVITY); vx = (hop.x - x) / fly; facing = Math.abs(vx) > 60 ? Math.sign(vx) : 0; grounded = false; start('air') } }
      else if (goal !== null) { const d = goal - x, fast = laps > 0 || Math.abs(d) > 420, v = size * (fast ? 2.6 : 1.05); start(fast ? 'run' : 'walk'); facing = Math.sign(d); if (Math.abs(d) < v * dt + 1) { goal = null; facing = 0; start('idle'); plan = rand(1.2, 3.5); if (laps-- > 0) { goal = rand(home!.left, home!.right); plan = 9 } } else x += Math.sign(d) * v * dt }
      else if ((plan -= dt) <= 0 && !calm()) { if (act === 'land' && mood !== 'free') obey(); else if (mood === 'free') { facing = 0; decide() } }
    }
  }
  const draw = (dt: number) => {
    const want = pose(act, since), k = 1 - Math.exp(-dt * pace(act))
    if (pointer && ['idle', 'wave', 'sit', 'stretch'].includes(act)) { const dx = pointer[0] - x, dy = pointer[1] - (y - size * 0.85); if (Math.hypot(dx, dy) < 700) { want.headY = (want.headY ?? 0) + Math.max(-0.95, Math.min(0.95, dx / 330)); want.headX = (want.headX ?? 0) + Math.max(-0.45, Math.min(0.5, dy / 420)) } }
    want.yaw = act === 'sleep' ? Math.PI / 2 : ['walk', 'run', 'air'].includes(act) ? facing * 1.15 : act === 'write' ? 0.42 : act === 'think' ? -0.22 : 0; if (drag || !grounded) want.roll = (want.roll ?? 0) + Math.max(-0.7, Math.min(0.7, -vx / 1500)) + tumble
    for (const j of JOINTS) now[j] += ((want[j] ?? 0) - now[j]) * (j === 'yaw' ? 1 - Math.exp(-dt * 8) : k)
    const n = now, r = rig; r.root.rotation.y = n.yaw; const s = n.squash; r.root.scale.set(1 - s * 0.6, 1 + s, 1 - s * 0.6)
    r.hips.position.y = 12 + n.up; r.hips.rotation.set(n.pitch, 0, n.roll); r.chest.rotation.set(n.lean, n.twist, 0); r.neck.rotation.set(n.headX, n.headY, n.headZ, 'YXZ')
    r.ra.rotation.set(n.raX, n.raY, n.raZ, 'ZXY'); r.la.rotation.set(n.laX, n.laY, n.laZ, 'ZXY'); r.re.rotation.x = n.reX; r.le.rotation.x = n.leX; r.rl.rotation.set(n.rlX, 0, n.rlZ); r.ll.rotation.set(n.llX, 0, n.llZ); r.rk.rotation.x = n.rkX; r.lk.rotation.x = n.lkX
    const show = act === 'write' && since > 0.25 ? 1 : 0; laptop.scale.setScalar(Math.max(0.001, laptop.scale.x + (show - laptop.scale.x) * Math.min(1, dt * 12))); laptop.visible = laptop.scale.x > 0.02; if (laptop.parent !== r.hips) r.hips.add(laptop)
    think += ((act === 'think' ? 1 : 0) - think) * Math.min(1, dt * 7); thoughts.visible = think > 0.02; thoughts.position.set(-1, 37, 0); thoughts.children.forEach((c, i) => { const w = Math.max(0, Math.sin(since * 4.2 - i * 0.75)); c.position.set((i - 1) * 3.4, w * 2.4, 0); c.scale.setScalar(Math.max(0.01, think * (0.75 + w * 0.4))); c.rotation.y = since * 1.4 + i })
    dream += ((act === 'sleep' && since > 1 ? 1 : 0) - dream) * Math.min(1, dt * 3); dreams.visible = dream > 0.02; dreams.children.forEach((c, i) => { const q = (since * 0.3 + i / 3) % 1; c.position.set(-13 - Math.sin(q * 5 + i) * 1.6 - q * 3, 9 + q * 17, 3); c.scale.setScalar(Math.max(0.01, dream * Math.sin(q * Math.PI) * (0.45 + q * 0.7))); c.rotation.z = Math.sin(q * 6) * 0.25 })
    for (const sp of sparks) { if (sp.life > 0) { sp.life -= dt; sp.v[1]! -= 70 * dt; sp.m.position.x += sp.v[0]! * dt; sp.m.position.y = Math.max(0.5, sp.m.position.y + sp.v[1]! * dt); sp.m.rotation.z += dt * 6; sp.m.scale.setScalar(Math.max(0.01, sp.life * 1.6)) } sp.m.visible = sp.life > 0 }
    shadow.visible = grounded; const lying = Math.min(1, Math.abs(n.pitch)); shadow.scale.x = (1 + lying * 1.2) * (1 - Math.min(0.5, Math.max(0, n.up) / 16)); shadow.position.set(0, 0.2, -6)
    wrap.style.transform = `translate3d(${x - size * W / 2}px,${y - size * H * 0.78}px,0)`; wrap.dataset.act = act; renderer.render(scene, camera)
  }
  const tick = (t: number) => { frame = requestAnimationFrame(tick); const dt = Math.min(0.04, (t - last) / 1000 || 0.016); if (act === 'sleep' && since > 3 && t - last < 30) return; last = t; step(dt); draw(dt) }
  const fit = () => { size = o.height ?? 104; wrap.style.width = `${size * W}px`; wrap.style.height = `${size * H}px`; renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); renderer.setSize(size * W, size * H, false); hand.setAttribute('aria-label', o.label ?? 'Buddy'); lit.color.set(o.accent ?? '#FF7628'); rim.color.set(o.accent ?? '#FF7628') }
  const pause = () => { cancelAnimationFrame(frame); if (!document.hidden) { last = performance.now(); frame = requestAnimationFrame(tick) } }

  const greet = () => { awake = 0; if (!grounded || hop || goal !== null && mood !== 'free') return; if (act === 'sleep') { mood = 'free'; start('stretch'); plan = 2.4 } else if (mood === 'free') { goal = null; facing = 0; const a = (['wave', 'happy', 'dance', 'wave'] as const)[Math.floor(Math.random() * 4)]!; start(a); plan = 2.4; if (a === 'happy') burst(8, 20, 30) } }
  hand.onpointerdown = e => { hand.setPointerCapture(e.pointerId); drag = { dx: x - e.clientX, dy: y - e.clientY, px: e.clientX, py: e.clientY, moved: false, at: performance.now() } }
  hand.onpointermove = e => { if (!drag) return; const t = performance.now(), dt = Math.max(8, t - drag.at) / 1000; vx += ((e.clientX - drag.px) / dt - vx) * 0.35; vy += ((e.clientY - drag.py) / dt - vy) * 0.35; if (!drag.moved && Math.hypot(e.clientX - x + drag.dx, e.clientY - y + drag.dy) > 5) { drag.moved = true; grounded = false; hop = null; goal = null; hand.style.cursor = 'grabbing' } if (drag.moved) { x = e.clientX + drag.dx; y = e.clientY + drag.dy } drag = { ...drag, px: e.clientX, py: e.clientY, at: t } }
  hand.onpointerup = hand.onpointercancel = () => { if (!drag) return; const { moved, at } = drag; drag = null; hand.style.cursor = 'grab'; if (!moved) { vx = vy = 0; start('idle'); greet(); return } if (performance.now() - at > 90) vx = vy = 0; vx = Math.max(-1500, Math.min(1500, vx)); vy = Math.max(-1500, Math.min(900, vy)); awake = 0; start('fall') }
  hand.onclick = e => { if (e.detail === 0) greet() } // the keyboard
  const look = (e: PointerEvent) => { pointer = [e.clientX, e.clientY] }
  addEventListener('pointermove', look, { passive: true }); document.addEventListener('visibilitychange', pause)
  ;(o.parent ?? document.body).append(wrap); fit(); pause()
  return {
    get act() { return act },
    mood(m) { if (m === mood && m !== 'happy') return; mood = m; awake = 0; if (m === 'happy') { moodAt = 2; burst(8, 22, 32) } if (m === 'sad') moodAt = 4; obey() },
    set(n) { const skin = n.skin !== undefined && n.skin !== o.skin; o = { ...o, ...n }; fit(); if (skin) { rig.hips.remove(laptop); scene.remove(rig.root); free(rig.root); rig = build(o.skin ?? nexusSkin()); scene.add(rig.root); burst(14, 16, 34) } },
    say(text, seconds = 4) { bubble.textContent = text; bubble.style.opacity = '1'; bubble.style.transform = 'translate(-50%,0) scale(1)'; hush = seconds },
    launch(px, py, dx, dy) { x = px; y = py; vx = dx; vy = dy; grounded = false; hop = null; goal = null; home = null; tumble = Math.sign(dx || 1) * 6; start('fall') },
    destroy() { cancelAnimationFrame(frame); removeEventListener('pointermove', look); document.removeEventListener('visibilitychange', pause); free(scene); renderer.dispose(); renderer.forceContextLoss(); wrap.remove() }
  }
}
