import { AmbientLight, BoxGeometry, CanvasTexture, CircleGeometry, DirectionalLight, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, NearestFilter, PerspectiveCamera, Scene, SRGBColorSpace, WebGLRenderer, type BufferAttribute, type Object3D } from 'three'
import { dressUp, itemIcon, type Gear, type Wears } from './gear.ts'
import { JOINTS, pace, pose, type Act, type Joint } from './pose.ts'
import { faces, nexusSkin, PARTS, type Skin } from './skin.ts'

export { loadSkin, nexusSkin, type Skin } from './skin.ts'
export { itemIcon, type Wears } from './gear.ts'
/** The buddy's body alone, for a scene of its own. */
export const figure = (skin: Skin) => build(skin)
/** What the AI is doing. `free` lets the buddy live its own life. */
export type Mood = 'free' | 'think' | 'write' | 'sleep' | 'happy' | 'sad'
/** What it is living through, for `talk`. */
export type Moment = 'hello' | 'idle' | 'poked' | 'tired-of-pokes' | 'held' | 'thrown' | 'hang' | 'top' | 'wall' | 'slide' | 'knock' | 'pushup' | 'yawn' | 'wake' | 'think' | 'write' | 'happy' | 'sad' | 'fly' | 'pearl' | 'mine' | 'fish' | 'slash' | 'revive'
/** A top edge to stand on, in window pixels. With `bottom` its sides can be climbed. `key` is the thing itself: the buddy rides it when it moves. */
export interface Perch { left: number; right: number; y: number; bottom?: number; key?: unknown }
/** An upright edge to climb. `side` is 1 when the wall is on the buddy's right, -1 on its left. */
export interface Wall { x: number; side: 1 | -1; top: number; bottom: number; key?: unknown }
export interface BuddyOptions {
  parent?: HTMLElement; skin?: Skin | null
  /** Armour, wings, tools: what each changes is up to the buddy. */
  wears?: Wears
  /** A press on the buddy. True means it was answered: it does nothing of its own. */
  poked?: () => boolean
  /** Stays where it is. */
  stay?: boolean
  /** On screen, in pixels. */
  height?: number
  /** Best place first. Read often, so the buddy follows when the page moves. */
  perches?: () => Perch[]
  /** Let go of after being carried. True means something took it: it does not fall. */
  dropped?: (x: number, y: number) => boolean
  /** Without it, the sides of the window. */
  walls?: () => Wall[]
  /** Gives a line for a moment, or null to stay quiet. */
  talk?: (m: Moment) => string | null
  /** False: the bottom of the window is only for landing, not for strolling. */
  floor?: boolean
  accent?: string; label?: string; calm?: boolean
  /** Seconds without news before it falls asleep. */
  sleepAfter?: number
}
export interface Buddy { mood(m: Mood): void; set(o: BuddyOptions): void; say(text: string, seconds?: number): void; /** Spirals into a point and is gone, until `eject`. */ swallow(x: number, y: number): void; eject(x: number, y: number, vx: number, vy: number): void; launch(x: number, y: number, vx: number, vy: number): void; destroy(): void; readonly act: Act; /** Where its feet are, in window pixels. */ readonly spot: { x: number; y: number } }

interface Grip { perch: Perch | null; wall: Wall | null; /** Direction of the wall; 0 hangs from an edge, back to us. */ side: -1 | 0 | 1; phase: 'climb' | 'hold' | 'slide' | 'pull'; time: number; goal: number; hold: number; x: number }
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
/** Puts every joint where it is now. */
const bend = (r: Rig, n: Record<Joint, number>) => {
  r.root.rotation.y = n.yaw; const s = n.squash; r.root.scale.set(1 - s * 0.6, 1 + s, 1 - s * 0.6)
  r.hips.position.y = 12 + n.up; r.hips.rotation.set(n.pitch, 0, n.roll); r.chest.rotation.set(n.lean, n.twist, 0); r.neck.rotation.set(n.headX, n.headY, n.headZ, 'YXZ')
  r.ra.rotation.set(n.raX, n.raY, n.raZ, 'ZXY'); r.la.rotation.set(n.laX, n.laY, n.laZ, 'ZXY'); r.re.rotation.x = n.reX; r.le.rotation.x = n.leX; r.rl.rotation.set(n.rlX, 0, n.rlZ); r.ll.rotation.set(n.llX, 0, n.llZ); r.rk.rotation.x = n.rkX; r.lk.rotation.x = n.lkX
}
const lights = (scene: Scene, accent: string) => { const sun = new DirectionalLight('#FFF4E8', 2.5), rim = new DirectionalLight(accent, 2.2); sun.position.set(-25, 45, 50); rim.position.set(35, 20, -35); scene.add(new AmbientLight('#FFFFFF', 1.5), sun, rim); return rim }
const still = () => Object.fromEntries(JOINTS.map(j => [j, 0])) as Record<Joint, number>
const same = (a: Wears = {}, b: Wears = {}) => [...new Set([...Object.keys(a), ...Object.keys(b)])].every(k => (a[k] ?? null) === (b[k] ?? null))
export interface Model { set(o: { skin?: Skin | null; wears?: Wears; accent?: string; act?: Act }): void; /** The picture as it is now. */ picture(): string; destroy(): void }
/** The buddy on a stand: turns when dragged, shows what it wears. */
export function mountModel(canvas: HTMLCanvasElement, o: { skin?: Skin | null; wears?: Wears; accent?: string; act?: Act; calm?: boolean }): Model | null {
  let renderer: WebGLRenderer; try { renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true }) } catch { return null }
  const scene = new Scene(), camera = new PerspectiveCamera(20, 1, 10, 600), rim = lights(scene, o.accent ?? '#FF7628'), now = still(); let rig = build(o.skin ?? nexusSkin()), gear = dressUp(rig, o.wears ?? {}, box, o.accent ?? '#FF7628'); scene.add(rig.root)
  let frame = 0, last = 0, since = 0, turn = -0.45, spin = 0, from: number | null = null
  const down = (e: PointerEvent) => { from = e.clientX; canvas.setPointerCapture(e.pointerId) }, move = (e: PointerEvent) => { if (from === null) return; spin = (e.clientX - from) * 0.012; turn += spin; from = e.clientX }, up = () => { from = null }
  canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up)
  const draw = (dt: number) => {
    const w = canvas.clientWidth || canvas.width, h = canvas.clientHeight || canvas.height, r = Math.min(2, devicePixelRatio || 1); if (canvas.width !== Math.round(w * r) || canvas.height !== Math.round(h * r)) { renderer.setPixelRatio(r); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix() }
    camera.position.set(0, 20, 50 / 2 / Math.tan(Math.PI / 18) / Math.min(1, w / h * 1.15)); camera.lookAt(0, 17, 0)
    const act = o.act ?? 'idle', want = pose(act, since), k = 1 - Math.exp(-dt * pace(act)); for (const j of JOINTS) now[j] += ((want[j] ?? 0) - now[j]) * k; if (from === null) { turn += spin; spin *= 0.94 } now.yaw = turn + Math.sin(since * 0.5) * 0.12
    bend(rig, now); gear.move(dt, { act, since, wind: 0, flying: act === 'fly' ? 1 : 0 }); renderer.render(scene, camera)
  }
  const tick = (t: number) => { frame = requestAnimationFrame(tick); const dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t; if (!o.calm) since += dt; draw(dt) }
  frame = requestAnimationFrame(tick)
  return {
    set(n) { const skin = n.skin !== undefined && n.skin !== o.skin, tint = n.accent !== undefined && n.accent !== o.accent, change = skin || tint || n.wears && !same(n.wears, o.wears); if (n.act && n.act !== o.act) since = 0; o = { ...o, ...n }; rim.color.set(o.accent ?? '#FF7628'); if (!change) return; gear.dispose(); if (skin) { scene.remove(rig.root); free(rig.root); rig = build(o.skin ?? nexusSkin()); scene.add(rig.root) } gear = dressUp(rig, o.wears ?? {}, box, o.accent ?? '#FF7628') },
    picture() { draw(0.016); return canvas.toDataURL('image/png') },
    destroy() { cancelAnimationFrame(frame); gear.dispose(); free(scene); renderer.dispose(); renderer.forceContextLoss(); canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerup', up); canvas.removeEventListener('pointercancel', up) }
  }
}
const free = (o: Object3D) => o.traverse(m => { if (m instanceof Mesh) { m.geometry.dispose(); const x = m.material as MeshLambertMaterial; x.map?.dispose(); x.dispose() } })

export function mountBuddy(options: BuddyOptions = {}): Buddy | null {
  let o = options, size = o.height ?? 104
  const wrap = document.createElement('div'), canvas = document.createElement('canvas'), hand = document.createElement('button'), bubble = document.createElement('div'), words = document.createElement('span'), tail = document.createElement('i')
  wrap.style.cssText = 'position:fixed;left:0;top:0;z-index:40;pointer-events:none;will-change:transform'; canvas.style.cssText = 'display:block;width:100%;height:100%'
  hand.type = 'button'; hand.style.cssText = 'position:absolute;border:0;background:none;padding:0;pointer-events:auto;cursor:grab;touch-action:none;left:34%;width:32%;top:30%;height:48%'
  bubble.setAttribute('aria-hidden', 'true'); bubble.style.cssText = 'position:absolute;left:50%;bottom:73%;transform:translate(-50%,6px) scale(.7);transform-origin:50% 100%;opacity:0;transition:opacity .25s,transform .35s cubic-bezier(.2,1.4,.4,1);width:max-content;max-width:210px;padding:.45em .8em;border-radius:12px;background:#F5F5F5;color:#101010;font-size:13px;line-height:1.35;text-align:center;box-shadow:0 8px 24px -8px rgb(0 0 0/.5)'
  tail.style.cssText = 'position:absolute;left:50%;bottom:-4px;width:10px;height:10px;margin-left:-5px;background:inherit;border-radius:0 0 3px 0;transform:rotate(45deg)'; words.style.cssText = 'position:relative;z-index:1'; bubble.append(tail, words)
  wrap.append(canvas, hand, bubble)
  let renderer: WebGLRenderer; try { renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' }) } catch { return null }
  const scene = new Scene(), camera = new PerspectiveCamera(20, W / H, 10, 600), rim = lights(scene, o.accent ?? '#FF7628')
  const span = 32 * H, dist = span / 2 / Math.tan(Math.PI / 18); camera.position.set(0, span * 0.28, dist) // the floor sits at 22% of the canvas
  const shadow = new Mesh(new CircleGeometry(7, 24), new MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.4, depthWrite: false })); shadow.scale.y = 0.13; shadow.position.z = -6; scene.add(shadow)
  let rig: Rig = build(o.skin ?? nexusSkin()); scene.add(rig.root); let gear: Gear = dressUp(rig, o.wears ?? {}, box, o.accent ?? '#FF7628'), flying: { t: number; long: number; from: [number, number]; over: [number, number]; to: Perch; x: number } | null = null, thrown: { t: number; from: [number, number]; to: Perch; x: number } | null = null, rocket = -1
  const ball = document.createElement('i'); ball.style.cssText = 'position:fixed;left:0;top:0;z-index:41;width:14px;height:14px;margin:-7px;pointer-events:none;display:none;image-rendering:pixelated;background-size:100% 100%'

  ball.style.backgroundImage = `url(${itemIcon('pearl')})`
  // Props, in voxels like everything else.
  const lit = new MeshBasicMaterial({ color: o.accent ?? '#FF7628' }), pale = new MeshBasicMaterial({ color: '#F5F5F5' }), metal = new MeshLambertMaterial({ color: '#4A4A4A' })
  const cube = (m: MeshBasicMaterial | MeshLambertMaterial, w: number, h: number, d: number, x = 0, y = 0, z = 0) => { const c = new Mesh(new BoxGeometry(w, h, d), m); c.position.set(x, y, z); return c }
  const laptop = new Group(), lid = new Group(); lid.position.set(0, 0.3, 3); lid.rotation.x = 0.35; lid.add(cube(metal, 9, 6, 0.4, 0, 3, 0), cube(lit, 2, 0.5, 0.1, 0, 3.6, 0.25), cube(lit, 2, 0.5, 0.1, 0, 2.1, 0.25), cube(lit, 0.5, 1.2, 0.1, -1, 2.85, 0.25), cube(lit, 0.5, 1.2, 0.1, 1, 2.85, 0.25)); laptop.add(cube(metal, 9, 0.5, 6), lid); laptop.position.set(0, 2.6, 8.6)
  const thoughts = new Group(); for (let i = 0; i < 3; i++) thoughts.add(cube(i === 1 ? lit : pale, 1.7, 1.7, 1.7)); scene.add(thoughts)
  const dreams = new Group(); for (let i = 0; i < 3; i++) { const z = new Group(); z.add(cube(pale, 3, 0.8, 0.8, 0, 1.4), cube(pale, 0.9, 0.9, 0.8, 0.5, 0.5), cube(pale, 0.9, 0.9, 0.8, -0.5, -0.4), cube(pale, 3, 0.8, 0.8, 0, -1.3)); dreams.add(z) } scene.add(dreams)
  const hues = Object.fromEntries((['#8E3BD1', '#C78BFF', '#3FBF5F', '#FFE066', '#FF5A4A', '#6FB6FF', '#8A8A8A', '#5E5E5E'] as const).map(c => [c, new MeshBasicMaterial({ color: c })]))
  const sparks = Array.from({ length: 34 }, () => { const m = cube(Math.random() < 0.5 ? lit : pale, 1, 1, 1); m.visible = false; scene.add(m); return { m, v: [0, 0], life: 0 } })
  const burst = (n: number, y: number, power: number, colours?: string[]) => { for (const s of sparks.filter(s => s.life <= 0).slice(0, n)) { s.m.material = colours ? hues[colours[Math.floor(Math.random() * colours.length)]!]! : Math.random() < 0.5 ? lit : pale; s.life = rand(0.4, 0.8); s.m.position.set(rand(-3, 3), y, rand(-2, 4)); s.v = [rand(-1, 1) * power, rand(0.4, 1.2) * power] } }

  const now = still()
  let act: Act = 'idle', since = 0, mood: Mood = 'free', moodAt = 0, x = innerWidth * 0.8, y = -60, vx = 0, vy = 0, grounded = false, tumble = 0
  let home: Perch | null = null, goal: number | null = null, hop: { perch: Perch | null; x: number; wait: number; grab: Grip | null; eta: number } | null = null, grip: Grip | null = null, plan = 1.5, facing = 0, frame = 0, last = 0, awake = 0, laps = 0, dream = 0, think = 0
  const stick = cube(hues['#FF5A4A']!, 1.6, 4, 1.6); scene.add(stick)
  let eaten: { t: number; x: number; y: number } | null = null, grow = 1
  let pointer: [number, number] | null = null, drag: { dx: number; dy: number; px: number; py: number; moved: boolean; at: number } | null = null, hush = 0, line = '', spoken = 0, quiet = 6, chatter = rand(14, 30), pokes = 0, pokedAt = 0, shift = 0, turn = 0
  const calm = () => o.calm || matchMedia('(prefers-reduced-motion: reduce)').matches
  const start = (a: Act) => { if (act !== a) { act = a; since = 0 } }
  const ground = (): Perch => ({ left: 0, right: innerWidth, y: innerHeight - 1 })
  const inset = () => size * 0.24, soft = (k: number) => { const e = Math.max(0, Math.min(1, k)); return e * e * (3 - 2 * e) }
  let known: Perch[] = [], turnOf = -1
  // Read once per picture. The feet stay inside the edges, so it never stands on air.
  const perches = () => { if (turnOf !== turn) { turnOf = turn; const m = inset(); known = [...(o.perches?.() ?? []).filter(p => p.y > size * 1.05 && p.y <= innerHeight - 4 && p.right - p.left > m * 2.6), ground()].map(p => ({ ...p, left: p.left + m, right: p.right - m })) } return known }
  const walls = (): Wall[] => (o.walls?.() ?? [{ x: 0, side: -1 as const, top: 0, bottom: innerHeight, key: 'left' }, { x: innerWidth, side: 1 as const, top: 0, bottom: innerHeight, key: 'right' }]).filter(w => w.bottom - w.top > size * 2.5)
  const under = (px: number, py: number) => perches().filter(p => px >= p.left - 12 && px <= p.right + 12 && p.y >= py - 4).sort((a, b) => a.y - b.y)[0] ?? perches().at(-1)!
  const again = (p: Perch) => p.key ? perches().filter(q => q.key === p.key).sort((a, b) => Math.abs(a.left - p.left) + Math.abs(a.right - p.right) - Math.abs(b.left - p.left) - Math.abs(b.right - p.right))[0] : perches().filter(q => Math.abs(q.left - p.left) < 90 && Math.abs(q.right - p.right) < 90).sort((a, b) => Math.abs(a.y - p.y) - Math.abs(b.y - p.y))[0]
  /** Says what fits the moment. Unasked lines keep their distance from one another. */
  const talk = (m: Moment, always = false) => { if (!always && quiet > 0) return; const s = o.talk?.(m); if (s) { speak(s, 1.8 + s.length * 0.06); quiet = 16 } }
  const speak = (s: string, seconds: number) => { line = s; spoken = 0; words.textContent = s; const w = bubble.offsetWidth; shift = w / 2; words.textContent = ''; bubble.style.minWidth = `${w}px`; bubble.style.opacity = '1'; hush = seconds + s.length * 0.028 }
  const GRIP = 0.2, REACH = 0.93 // how far it keeps from a wall, and how far below an edge its feet hang
  const jumpTo = (p: Perch, tx = rand(p.left, p.right), hurry = mood !== 'free') => {
    const at = Math.max(p.left, Math.min(p.right, tx)), higher = y - p.y > size * 0.45, room = p.y + size * 1.02 < innerHeight; let grab: Grip | null = null
    if (higher && !hurry && Math.random() < 0.7) {
      const side = x < p.left ? 1 : x > p.right ? -1 : Math.random() < 0.5 ? 1 : -1, edge = side === 1 ? p.left - inset() - size * GRIP : p.right + inset() + size * GRIP, tall = (p.bottom ?? p.y) - p.y
      if (!gear.has('elytra') && !gear.has('pearl') && tall > size * 1.15 && edge > size * 0.3 && edge < innerWidth - size * 0.3 && Math.abs(edge - x) < 700 && Math.random() < 0.75) grab = { perch: p, wall: null, side, phase: 'climb', time: 0, goal: 0, hold: 0, x: edge }
      else if (room) grab = { perch: p, wall: null, side: 0, phase: 'hold', time: 0, goal: 0, hold: rand(0.7, 2), x: at }
    }
    if (!grab && quick(p, at, hurry)) return
    hop = { perch: p, x: grab?.x ?? at, wait: 0.2, grab, eta: 0 }; goal = null; if (grounded) start('crouch')
  }
  /** By wing or by pearl, when it has them. */
  const quick = (p: Perch, at: number, hurry: boolean) => {
    const far = Math.hypot(at - x, p.y - y); if (!grounded || far < size * 1.6) return false
    if (gear.has('pearl') && (hurry || Math.random() < 0.5)) { thrown = { t: 0, from: [x, y - size * 0.95], to: p, x: at }; goal = null; hop = null; facing = 0; start('throw'); return true }
    if (gear.has('elytra') && Math.random() < (hurry ? 1 : 0.8)) { flying = { t: 0, long: Math.max(0.9, far / (hurry ? 900 : 520)), from: [x, y], over: [(x + at) / 2 + rand(-60, 60), Math.max(size * 1.1, Math.min(y, p.y) - rand(0.7, 1.8) * size)], to: p, x: at }; goal = null; hop = null; grounded = false; talk('fly'); start('fly'); return true }
    return false
  }
  const curve = (a: number, b: number, c: number, k: number) => (1 - k) ** 2 * a + 2 * k * (1 - k) * b + k * k * c
  const fly = (dt: number) => {
    const f = flying!, p = again(f.to); if (!p) { flying = null; return drop() } f.t += dt / f.long; const k = soft(Math.min(1, f.t)), at = Math.max(p.left, Math.min(p.right, f.x)), nx = curve(f.from[0], f.over[0], at, k), ny = curve(f.from[1], f.over[1], p.y, k)
    vx = (nx - x) / Math.max(dt, 0.001); facing = Math.abs(vx) > 20 ? Math.sign(vx) : facing; x = nx; y = ny; start(f.t > 0.86 ? 'land' : 'fly'); if (f.t >= 1) { flying = null; vx = vy = 0; y = p.y; home = p; grounded = true; facing = 0; since = 0; plan = 0.45; burst(5, 0.6, 20) }
  }
  const toss = (dt: number) => {
    const q = thrown!, p = again(q.to); q.t += dt; if (!p) { thrown = null; ball.style.display = 'none'; start('idle'); return }
    const at = Math.max(p.left, Math.min(p.right, q.x)), k = (q.t - 0.3) / 0.55; if (k < 0) return
    ball.style.display = ''; ball.style.transform = `translate3d(${q.from[0] + (at - q.from[0]) * k}px,${curve(q.from[1], Math.min(q.from[1], p.y) - size * 1.1, p.y - 6, k)}px,0) rotate(${k * 500}deg)`
    if (k >= 1) { thrown = null; ball.style.display = 'none'; x = at; y = p.y; home = p; grounded = true; grow = 0.55; burst(18, 14, 34, ['#8E3BD1', '#C78BFF']); start('land'); plan = 0.6; talk('pearl') }
  }
  const toWall = (w: Wall) => { const bx = w.x - w.side * size * GRIP; hop = { perch: null, x: bx, wait: 0.22, eta: 0, grab: { perch: null, wall: w, side: w.side, phase: 'climb', time: 0, goal: rand(Math.max(w.top, 60) + size * 1.15, Math.max(w.top + size * 1.3, y - size * 1.6)), hold: rand(2, 4.5), x: bx } }; goal = null; start('crouch') }
  /** Off the ground, on a curve that ends exactly where it wants to go. */
  const leap = () => {
    const h = hop!, g = h.grab, to = h.perch && (again(h.perch) ?? h.perch), ty = !g ? to!.y : g.side === 0 ? to!.y + size * REACH : g.wall ? y - size * rand(0.7, 1.1) : Math.min(y - size * 0.2, Math.min(to!.bottom ?? 1e9, to!.y + size * 2.6))
    const rise = Math.max(g ? 24 : 50, y - ty + (g ? 14 : 46)); vy = -Math.sqrt(2 * GRAVITY * rise); h.eta = -vy / GRAVITY + Math.sqrt(2 * Math.max(1, ty - (y - rise)) / GRAVITY)
    vx = (h.x - x) / h.eta; facing = Math.abs(vx) > 60 ? Math.sign(vx) : 0; grounded = false; grip = null; start('air'); if (!g && Math.abs(vx) > 260 && Math.random() < 0.4) tumble = -Math.sign(vx) * Math.PI * 2
  }
  const drop = () => { grip = null; hop = null; home = null; grounded = false; vx = vy = 0; start('fall') }
  /** Holding on: hanging from an edge, going up a wall, resting there, sliding, pulling itself up. */
  const hold = (dt: number) => {
    const g = grip!; g.time += dt; vx = vy = 0
    if (g.perch) {
      const p = again(g.perch); if (!p) return drop(); g.perch = p
      const foot = p.y + size * REACH, bx = g.side === 0 ? Math.max(p.left, Math.min(p.right, g.x)) : g.side === 1 ? p.left - inset() - size * GRIP : p.right + inset() + size * GRIP
      if (g.phase === 'pull') { const k = soft(g.time / 0.62), over = g.side ? soft((g.time - 0.26) / 0.36) : 0, inX = g.side === 1 ? p.left + 4 : p.right - 4; y = p.y + (g.goal - p.y) * (1 - k); x = bx + (inX - bx) * over; start('pull'); if (g.time >= 0.66) { x = g.side ? inX : bx; y = p.y; home = p; grip = null; grounded = true; facing = 0; start('land'); plan = 0.4; if (Math.random() < 0.5) talk('top') } return }
      x = bx
      if (g.side === 0) { y = foot; start('hang'); if (g.time > 0.35 && g.time - dt <= 0.35 && Math.random() < 0.6) talk('hang'); if (g.time > g.hold || mood !== 'free') { g.phase = 'pull'; g.time = 0; g.goal = p.y + size * REACH } return }
      start('climb'); y -= size * 0.95 * dt * (0.55 + 0.9 * Math.abs(Math.cos(since * 9.5))); y = Math.min(y, p.y + size * 3.2); if (y <= p.y + size * 0.72) { g.phase = 'pull'; g.time = 0; g.goal = y } return
    }
    const w = walls().find(q => q.key === g.wall!.key && q.side === g.side); if (!w) return drop(); g.wall = w; x = w.x - w.side * size * GRIP
    const off = () => { const all = perches(), far = all.filter(p => p.y > y + size * 0.4 || all.length === 1); grip = null; jumpTo(mood !== 'free' ? all[0]! : far[Math.floor(Math.random() * far.length)] ?? all[0]!, undefined, true); leap() }
    if (mood !== 'free') return off()
    if (g.phase === 'climb') { start('climb'); y -= size * 1.05 * dt * (0.55 + 0.9 * Math.abs(Math.cos(since * 9.5))); if (y <= g.goal) { g.phase = 'hold'; g.time = 0 } }
    else if (g.phase === 'hold') { start('cling'); if (g.time > 0.6 && g.time - dt <= 0.6) talk('wall'); if (g.time > g.hold) { if (Math.random() < 0.45 && w.bottom - y > size) { g.phase = 'slide'; g.time = 0; g.goal = Math.min(w.bottom - size * 0.3, y + size * rand(1, 3)); talk('slide') } else off() } }
    else { start('slide'); y += size * Math.min(3.4, 0.5 + g.time * 3) * dt; if (Math.random() < dt * 9) burst(1, 26, 12); if (y >= g.goal) off() }
  }

  /** Its own ideas, when the AI has nothing to do. */
  const decide = () => {
    if (awake > (o.sleepAfter ?? 75)) { start('sleep'); plan = 1e9; return }
    if (o.stay) { start('idle'); plan = 2; return }
    const all = perches(), best = all[0]!, r = Math.random()
    if (o.floor === false && all.length > 1) all.pop()
    if (home && !all.some(p => p.key ? p.key === home!.key : p.y === home!.y)) return jumpTo(best)
    if (all.length > 1 && r < 0.24) return jumpTo(all[Math.floor(Math.random() * all.length)]!)
    if (r < 0.36) { const w = walls().filter(w => Math.abs(w.x - x) < 640 && y - w.top > size * 3 && w.bottom >= y - size); if (w.length) return toWall(w[Math.floor(Math.random() * w.length)]!) }
    if (r < 0.54) { goal = home ? rand(home.left, home.right) : x; plan = 12; laps = Math.random() < 0.25 ? 1 : 0; return }
    const next: [Act, number][] = [['idle', rand(2, 4)], ['sit', rand(5, 9)], ['wave', 2.2], ['stretch', 2.4], ['dance', 4], ['look', 4.2], ['yawn', 2.6], ['pushup', 5], ['spin', 1.1], ['knock', 3], ['clap', 2.4]]
    if (gear.has('pickaxe')) next.push(['mine', 3.7], ['mine', 3.1]); if (gear.has('sword')) next.push(['slash', 3.2], ['slash', 4.8]); if (gear.has('rod')) next.push(['fish', rand(9, 16)], ['fish', rand(9, 16)]); if (gear.has('jukebox')) next.push(['dance', 7])
    const [a, d] = next[Math.floor(Math.random() * next.length)]!; start(a); plan = d; if (a === 'knock' || a === 'pushup' || a === 'yawn' || a === 'mine' || a === 'slash' || a === 'fish') talk(a)
  }
  const obey = () => {
    if (!grounded || drag || hop || grip || thrown || calm() || act === 'revive') return
    const best = perches()[0]!
    if (mood !== 'free' && mood !== 'sad' && home && Math.abs(best.y - home.y) > 6 && act !== 'sleep') return jumpTo(best, Math.max(best.left, Math.min(best.right, x)))
    goal = null
    if (mood === 'free') { if (['think', 'write', 'happy', 'sad', 'sleep', 'revive'].includes(act)) start(act === 'sleep' ? 'stretch' : 'idle'); plan = act === 'stretch' ? 2.4 : rand(1, 2) }
    else start(mood)
  }

  const step = (dt: number) => {
    since += dt
    if (eaten) { eaten.t += dt; const k = Math.min(1, dt * (1 + eaten.t * 5)); x += (eaten.x - x) * k; y += (eaten.y + size * 0.5 - y) * k; start('fall'); return }
    grow = Math.min(1, grow + dt * 1.6); awake += mood === 'free' && !drag ? dt : 0; if (mood !== 'free') awake = 0
    if ((mood === 'happy' || mood === 'sad') && (moodAt -= dt) <= 0) { mood = 'free'; obey() }
    quiet -= dt; if (hush > 0) { spoken = Math.min(line.length, spoken + dt * 36); words.textContent = line.slice(0, Math.ceil(spoken)); if ((hush -= dt) <= 0) bubble.style.opacity = '0' }
    if (mood === 'free' && act !== 'sleep' && !drag && (chatter -= dt) <= 0) { chatter = rand(45, 110); talk('idle') }
    if (rocket >= 0 && (rocket += dt) > 0.55) { rocket = -1; burst(26, 46, 44, ['#FF5A4A', '#FFE066', '#6FB6FF', '#C78BFF']) }
    if (act === 'mine' && since % 0.62 < 0.5 && (since + dt) % 0.62 >= 0.5) burst(4, 1, 24, ['#8A8A8A', '#5E5E5E'])
    if (act === 'revive') { if (since > 0.6 && since - dt <= 0.6) { burst(24, 26, 34, ['#3FBF5F', '#FFE066']); talk('revive', true) } if (since > 2.6) { mood = 'free'; start('idle'); obey() } }
    if (drag?.moved) { flying = null; thrown = null; ball.style.display = 'none'; start('held') } else if (flying) fly(dt); else if (thrown) toss(dt); else if (grip) hold(dt)
    else if (!grounded && hop?.grab) { vy += GRAVITY * dt; x += vx * dt; y += vy * dt; tumble *= 0.9; if ((hop.eta -= dt) <= 0) { grip = hop.grab; hop = null; grip.time = 0; burst(2, 28, 12) } }
    else if (!grounded) {
      vy += GRAVITY * dt; const glide = !hop && gear.has('elytra') && vy > 200; if (glide) { vy = Math.min(vy, 260); vx += Math.sin(since * 2.4) * 900 * dt; facing = Math.abs(vx) > 40 ? Math.sign(vx) : 0; tumble *= 0.8; start('fly') } x += vx * dt; y += vy * dt; tumble += (0 - tumble) * Math.min(1, dt * 2.2); if (x < size * 0.3 || x > innerWidth - size * 0.3) { vx *= -0.45; x = Math.max(size * 0.3, Math.min(innerWidth - size * 0.3, x)) }
      if (vy > 0) { const p = hop?.perch && again(hop.perch) || under(x, y - vy * dt); if (y >= p.y) { y = p.y; home = p; grounded = true; tumble = 0; hop = null; if (vy > 500) burst(Math.min(9, vy / 130), 0.6, 26); const hard = vy > 1300; vx = vy = 0; start('land'); plan = 0.45; if (hard) talk('thrown') } else if (act === 'air' && !hop) start('fall') }
    } else {
      const p = home && again(home); if (p) { home = p; y = p.y; x = Math.max(p.left, Math.min(p.right, x)) } else { grounded = false; home = null; hop = null; vy = 0; start('fall'); return }
      if (hop) { if ((hop.wait -= dt) <= 0) leap() }
      else if (goal !== null) { const d = goal - x, fast = laps > 0 || Math.abs(d) > 420, v = size * (fast ? 2.6 : 1.05); start(fast ? 'run' : 'walk'); facing = Math.sign(d); if (Math.abs(d) < v * dt + 1) { goal = null; facing = 0; start('idle'); plan = rand(1.2, 3.5); if (laps-- > 0) { goal = rand(home!.left, home!.right); plan = 9 } } else x += Math.sign(d) * v * dt }
      else if ((plan -= dt) <= 0 && !calm()) { if (act === 'land') { if (mood !== 'free') obey(); else { start('idle'); plan = rand(1.5, 4) } } else if (mood === 'free') { facing = 0; decide() } }
    }
  }
  const draw = (dt: number) => {
    const want = pose(act, since), k = 1 - Math.exp(-dt * pace(act))
    if (pointer && ['idle', 'wave', 'sit', 'stretch', 'clap'].includes(act)) { const dx = pointer[0] - x, dy = pointer[1] - (y - size * 0.85); if (Math.hypot(dx, dy) < 700) { want.headY = (want.headY ?? 0) + Math.max(-0.95, Math.min(0.95, dx / 330)); want.headX = (want.headX ?? 0) + Math.max(-0.45, Math.min(0.5, dy / 420)) } }
    want.yaw = act === 'climb' || act === 'slide' ? (grip?.side || 1) * Math.PI / 2 : act === 'cling' ? (grip?.side || 1) * 1.15 : act === 'hang' ? Math.PI : act === 'pull' ? (grip?.side ? grip.side * Math.PI / 2 : Math.PI) : act === 'spin' ? soft((since - 0.15) / 0.7) * Math.PI * 2 : act === 'pushup' ? Math.PI / 2 - 0.25 : act === 'sleep' ? Math.PI / 2 : ['walk', 'run', 'air'].includes(act) ? facing * 1.15 : act === 'write' ? 0.42 : act === 'fly' ? facing * 1.05 : act === 'throw' ? (thrown ? Math.sign(thrown.x - x) : 1) * 0.8 : act === 'mine' ? 0.7 : act === 'slash' ? 0.45 : act === 'fish' ? 0.55 : act === 'think' ? -0.22 : 0; if (act === 'cling' && grip?.side === 1) want.headY = -(want.headY ?? 0); if (act !== 'spin' && now.yaw > 4) now.yaw -= Math.PI * 2
    if (!grip && !flying && act !== 'fly' && (drag || !grounded)) want.roll = (want.roll ?? 0) + Math.max(-0.7, Math.min(0.7, -vx / 1500)) + tumble
    for (const j of JOINTS) now[j] += ((want[j] ?? 0) - now[j]) * (j === 'yaw' ? 1 - Math.exp(-dt * (act === 'spin' ? 26 : grip ? 13 : 8)) : k)
    const n = now, r = rig; bend(r, n); gear.move(dt, { act, since, wind: act === 'walk' || act === 'run' ? (act === 'run' ? 2.6 : 1.05) : vx / size, flying: act === 'fly' ? 1 : 0 }); stick.visible = rocket >= 0; if (rocket >= 0) stick.position.set(0, 22 + rocket * 46, 6)
    const show = act === 'write' && since > 0.25 ? 1 : 0; laptop.scale.setScalar(Math.max(0.001, laptop.scale.x + (show - laptop.scale.x) * Math.min(1, dt * 12))); laptop.visible = laptop.scale.x > 0.02; if (laptop.parent !== r.hips) r.hips.add(laptop)
    think += ((act === 'think' ? 1 : 0) - think) * Math.min(1, dt * 7); thoughts.visible = think > 0.02; thoughts.position.set(-1, 37, 0); thoughts.children.forEach((c, i) => { const w = Math.max(0, Math.sin(since * 4.2 - i * 0.75)); c.position.set((i - 1) * 3.4, w * 2.4, 0); c.scale.setScalar(Math.max(0.01, think * (0.75 + w * 0.4))); c.rotation.y = since * 1.4 + i })
    dream += ((act === 'sleep' && since > 1 ? 1 : 0) - dream) * Math.min(1, dt * 3); dreams.visible = dream > 0.02; dreams.children.forEach((c, i) => { const q = (since * 0.3 + i / 3) % 1; c.position.set(-13 - Math.sin(q * 5 + i) * 1.6 - q * 3, 9 + q * 17, 3); c.scale.setScalar(Math.max(0.01, dream * Math.sin(q * Math.PI) * (0.45 + q * 0.7))); c.rotation.z = Math.sin(q * 6) * 0.25 })
    for (const sp of sparks) { if (sp.life > 0) { sp.life -= dt; sp.v[1]! -= 70 * dt; sp.m.position.x += sp.v[0]! * dt; sp.m.position.y = Math.max(0.5, sp.m.position.y + sp.v[1]! * dt); sp.m.rotation.z += dt * 6; sp.m.scale.setScalar(Math.max(0.01, sp.life * 1.6)) } sp.m.visible = sp.life > 0 }
    shadow.visible = grounded; const lying = Math.min(1, Math.abs(n.pitch)); shadow.scale.x = (1 + lying * 1.2) * (1 - Math.min(0.5, Math.max(0, n.up) / 16)); shadow.position.set(0, 0.2, -6)
    if (hush > 0) { const left = x - shift, d = Math.max(8 - left, 0) + Math.min(innerWidth - 8 - x - shift, 0), up = Math.min(0, y - size * H * 0.78 + size * H * 0.27 - bubble.offsetHeight - 8); bubble.style.transform = `translate(calc(-50% + ${d}px),${-up}px) scale(1)`; tail.style.left = `calc(50% - ${Math.max(-shift + 16, Math.min(shift - 16, d))}px)` } else bubble.style.transform = 'translate(-50%,6px) scale(.7)'
    const gone = eaten ? Math.max(0, 1 - eaten.t / 1.3) : grow, turned = eaten ? eaten.t * eaten.t * 520 : (1 - grow) * -540
    wrap.style.transformOrigin = `${size * W / 2}px ${size * H * 0.78 - size * 0.5}px`; wrap.style.visibility = gone > 0.01 ? '' : 'hidden'
    wrap.style.transform = `translate3d(${x - size * W / 2}px,${y - size * H * 0.78}px,0) rotate(${turned}deg) scale(${gone})`; wrap.dataset.act = act; renderer.render(scene, camera)
  }
  const tick = (t: number) => { frame = requestAnimationFrame(tick); turn++; const dt = Math.min(0.04, (t - last) / 1000 || 0.016); if (act === 'sleep' && since > 3 && t - last < 30) return; last = t; step(dt); draw(dt) }
  const fit = () => { size = o.height ?? 104; wrap.style.width = `${size * W}px`; wrap.style.height = `${size * H}px`; renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); renderer.setSize(size * W, size * H, false); hand.setAttribute('aria-label', o.label ?? 'Buddy'); lit.color.set(o.accent ?? '#FF7628'); rim.color.set(o.accent ?? '#FF7628') }
  const pause = () => { cancelAnimationFrame(frame); if (!document.hidden) { last = performance.now(); frame = requestAnimationFrame(tick) } }

  const greet = () => {
    if (o.poked?.()) { awake = 0; return }
    awake = 0; const t = performance.now(); pokes = t - pokedAt < 1800 ? pokes + 1 : 1; pokedAt = t; talk(act === 'sleep' ? 'wake' : pokes > 4 ? 'tired-of-pokes' : 'poked', true); if (pokes > 4 && grounded && !hop) { start('knock'); plan = 1.6; return }
    if (!grounded || hop || goal !== null && mood !== 'free') return; if (act === 'sleep') { mood = 'free'; start('stretch'); plan = 2.4 } else if (mood === 'free') { goal = null; facing = 0; const a = (['wave', 'happy', 'dance', 'spin', 'clap'] as const)[Math.floor(Math.random() * 5)]!; start(a); plan = a === 'spin' ? 1.1 : 2.4; if (a === 'happy') burst(8, 20, 30) } }
  hand.onpointerdown = e => { hand.setPointerCapture(e.pointerId); drag = { dx: x - e.clientX, dy: y - e.clientY, px: e.clientX, py: e.clientY, moved: false, at: performance.now() } }
  hand.onpointermove = e => { if (!drag) return; const t = performance.now(), dt = Math.max(8, t - drag.at) / 1000; vx += ((e.clientX - drag.px) / dt - vx) * 0.35; vy += ((e.clientY - drag.py) / dt - vy) * 0.35; if (!drag.moved && Math.hypot(e.clientX - x + drag.dx, e.clientY - y + drag.dy) > 5) { drag.moved = true; grounded = false; hop = null; grip = null; flying = null; thrown = null; talk('held'); goal = null; hand.style.cursor = 'grabbing' } if (drag.moved) { x = e.clientX + drag.dx; y = e.clientY + drag.dy } drag = { ...drag, px: e.clientX, py: e.clientY, at: t } }
  hand.onpointerup = hand.onpointercancel = () => { if (!drag) return; const { moved, at } = drag; drag = null; hand.style.cursor = 'grab'; if (moved && o.dropped?.(x, y - size * 0.5)) return; if (!moved) { vx = vy = 0; if (!grip) start(act === 'held' ? 'idle' : act); greet(); return } if (performance.now() - at > 90) vx = vy = 0; vx = Math.max(-1500, Math.min(1500, vx)); vy = Math.max(-1500, Math.min(900, vy)); awake = 0; start('fall') }
  hand.onclick = e => { if (e.detail === 0) greet() } // the keyboard
  const look = (e: PointerEvent) => { pointer = [e.clientX, e.clientY] }
  addEventListener('pointermove', look, { passive: true }); document.addEventListener('visibilitychange', pause)
  ;(o.parent ?? document.body).append(wrap, ball); fit(); pause(); const first = setTimeout(() => talk('hello', true), 2200)
  return {
    get act() { return act }, get spot() { return { x, y } },
    mood(m) { if (m === mood && m !== 'happy') return; mood = m; awake = 0; if (m === 'happy') { moodAt = 2; burst(8, 22, 32); if (gear.has('firework')) { rocket = 0; moodAt = 3 } } if (m === 'sad') { moodAt = 4; if (gear.has('totem') && grounded && !drag && !hop && !grip && !thrown && !calm()) { goal = null; start('revive'); return } } obey(); if (m === 'think' || m === 'write' || m === 'happy' || m === 'sad') talk(m, m === 'sad') },
    set(n) { const skin = n.skin !== undefined && n.skin !== o.skin; const dressed = skin || n.wears && !same(n.wears, o.wears) || n.accent !== undefined && n.accent !== o.accent; o = { ...o, ...n }; fit(); if (dressed) gear.dispose(); if (skin) { rig.hips.remove(laptop); scene.remove(rig.root); free(rig.root); rig = build(o.skin ?? nexusSkin()); scene.add(rig.root) } if (dressed) { gear = dressUp(rig, o.wears ?? {}, box, o.accent ?? '#FF7628'); burst(14, 16, 34) } },
    say(text, seconds = 4) { speak(text, seconds); quiet = 16 },
    swallow(px, py) { eaten = { t: 0, x: px, y: py }; drag = null; grip = null; hop = null; home = null; goal = null; flying = null; thrown = null; grounded = false; hush = 0; bubble.style.opacity = '0' },
    eject(px, py, dx, dy) { eaten = null; grow = 0; x = px; y = py; vx = dx; vy = dy; grounded = false; tumble = Math.sign(dx || 1) * 6; start('fall') },
    launch(px, py, dx, dy) { x = px; y = py; vx = dx; vy = dy; grounded = false; hop = null; grip = null; flying = null; thrown = null; goal = null; home = null; tumble = Math.sign(dx || 1) * 6; start('fall') },
    destroy() { clearTimeout(first); cancelAnimationFrame(frame); removeEventListener('pointermove', look); document.removeEventListener('visibilitychange', pause); gear.dispose(); free(scene); for (const m of Object.values(hues)) m.dispose(); renderer.dispose(); renderer.forceContextLoss(); wrap.remove(); ball.remove() }
  }
}
