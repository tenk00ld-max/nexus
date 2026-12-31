/** What the buddy wears and carries. Everything is drawn here, pixel by pixel: no picture comes from the game. */
import { BoxGeometry, CanvasTexture, Color, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, NearestFilter, PointLight, RepeatWrapping, SRGBColorSpace, Vector3, type Object3D } from 'three'
import type { Act } from './pose.ts'
import { faces, PARTS } from './skin.ts'

/** By place on the body: head, chest, legs, feet, back, hand, shoulder, pocket, magic. */
export type Wears = Record<string, string | null | undefined>

// ---- pixels
interface Grid { w: number; h: number; at: (string | undefined)[] }
type Pen = { dot(x: number, y: number, c: string): void; line(x0: number, y0: number, x1: number, y1: number, c: string): void }
const grid = (w: number, h: number, paint: (p: Pen) => void): Grid => {
  const at: (string | undefined)[] = Array(w * h).fill(undefined), dot = (x: number, y: number, c: string) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < w && y < h) at[y * w + x] = c }
  paint({ dot, line(x0, y0, x1, y1, c) { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1); for (let i = 0; i <= n; i++) dot(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, c) } }); return { w, h, at }
}
const art = (rows: string[], key: Record<string, string>) => grid(rows[0]!.length, rows.length, p => rows.forEach((r, y) => [...r].forEach((c, x) => { if (key[c]) p.dot(x, y, key[c]) })))
const WOOD = '#6B4A2B', BARK = '#4E3420', PALE = '#8A6239'
const handle = (p: Pen, x: number, y: number, n: number) => { for (let i = 0; i < n; i++) { p.dot(x + i, y - i, i % 3 ? WOOD : PALE); p.dot(x + i + 1, y - i, BARK) } }
const TOOLS: Record<string, () => Grid> = {
  torch: () => grid(4, 12, p => { for (let y = 3; y < 12; y++) { p.dot(1, y, WOOD); p.dot(2, y, y % 3 ? BARK : WOOD) } p.dot(1, 1, '#FFE9A0'); p.dot(2, 1, '#FFC93C'); p.dot(1, 2, '#FFC93C'); p.dot(2, 2, '#FF8A1F'); p.dot(1, 0, '#FFF6D8') }),
  pickaxe: () => grid(14, 14, p => { handle(p, 0, 13, 10); for (let t = 0; t <= 1; t += 0.03) { const x = (1 - t) ** 2 * 2 + 2 * t * (1 - t) * 11.5 + t * t * 12, y = (1 - t) ** 2 * 1 + 2 * t * (1 - t) * 1.5 + t * t * 11; p.dot(x, y, t < 0.5 ? '#8FF3EA' : '#4AC9C3'); p.dot(x - 1, y + 1, '#2B8F90') } }),
  sword: () => grid(15, 15, p => { p.line(5, 9, 13, 1, '#A6FBF3'); p.line(5, 8, 12, 1, '#5FDDD6'); p.line(6, 9, 13, 2, '#2F9C9B'); p.dot(14, 0, '#E9FFFD'); p.line(2, 7, 7, 12, '#27757A'); p.line(3, 7, 7, 11, '#3DAFAD'); p.line(1, 13, 4, 10, WOOD); p.dot(0, 14, '#3DAFAD'); p.dot(1, 14, '#27757A') }),
  rod: () => grid(16, 16, p => { p.line(0, 15, 14, 1, WOOD); p.line(1, 15, 6, 10, PALE); p.dot(3, 14, '#B9B9B9'); p.dot(4, 14, '#7D7D7D'); p.dot(15, 0, '#E8E8E8') }),
  pearl: () => grid(8, 8, p => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const d = Math.hypot(x - 3.5, y - 3.5); if (d < 4) p.dot(x, y, d > 3.1 ? '#0A3A36' : Math.hypot(x - 2.5, y - 2.4) < 1.2 ? '#B7F5DE' : x + y > 8 ? '#12574F' : '#1F8A78') } }),
  firework: () => art(['..r..', '.rwr.', '.rrr.', '.rwr.', '.rrr.', '.rwr.', '.rrr.', '..s..', '..s..', '..s..', '..s..'], { r: '#D93A3A', w: '#F4EDE4', s: PALE }),
  totem: () => art(['..gggg..', '.gyyyyg.', '.gEyyEg.', '.gyddyg.', '.gyyyyg.', 'gyggggyg', 'gygyygyg', '.dgyygd.', '..gyyg..', '..gddg..', '..d..d..'], { g: '#D9A92E', y: '#FBE27A', E: '#1FA35B', d: '#8D6414' }),
  book: () => art(['.pppppp.', 'pPPPPPPw', 'pPyyPPPw', 'pPyPPyPw', 'pPPPyyPw', 'pPPPPPPw', 'pppppppw', '.wwwwwww'], { p: '#6D2A8C', P: '#9A43C4', y: '#FFD75E', w: '#EFE4CC' }),
  jukebox: () => art(['bbbbbbbb', 'bWWWWWWb', 'bWWddWWb', 'bWdkkdWb', 'bWWddWWb', 'bWoWWoWb', 'bWWWWWWb', 'bbbbbbbb'], { b: BARK, W: '#8A5A3A', d: '#3A2416', k: '#101010', o: '#B9784E' }),
  parrot: () => art(['..rrr...', '.rrkrg..', '.rrrrgg.', '..rrr...', '.brrry..', '.bbrry..', '..brr...', '...bb...'], { r: '#D8342B', k: '#111111', g: '#4B4B4B', b: '#2C62C9', y: '#F2C530' }),
  cape: () => art(['.aaaaaa.', '.aAAAAa.', '.aAAAAa.', '.aAAAAa.', '.aAAAAa.', '.aAAAAa.', '.aAAAAa.', '.aaaaaa.'], { a: '#B8480F', A: '#FF7628' }),
  elytra: () => art(['...ll...', '.llLLll.', 'llLLLLll', 'lLLmmLLl', 'lLm..mLl', 'lL....Ll', 'lm....ml', 'm......m'], { l: '#8F8AA6', L: '#C3BED6', m: '#6A6580' })
}
const METAL: Record<string, [base: string, dark: string, light: string, trim: string]> = { leather: ['#96592F', '#6E3E1E', '#B5733F', '#4E2A13'], iron: ['#D3D6D9', '#9DA3A8', '#F6F8F9', '#7D858B'], gold: ['#F2C230', '#C28C15', '#FFE98A', '#9A6A0B'], diamond: ['#4FD6CF', '#279A9C', '#B4FAF3', '#1B6F75'], netherite: ['#4A434B', '#312B33', '#6B626C', '#B98B3E'] }
const PIECE: Record<string, string[]> = {
  head: ['........', '.llllll.', 'lbbbbbbl', 'bbbbbbbb', 'bbttttbb', 'bd....db', 'bd....db', '........'], chest: ['ll....ll', 'lbb..bbl', 'bbbbbbbb', 'bdbttbdb', '..bbbb..', '..bbbb..', '..dbbd..', '..dddd..'],
  legs: ['.tttttt.', '.lbbbbl.', '.bbbbbb.', '.bbddbb.', '.bb..bb.', '.bb..bb.', '.bb..bb.', '.dd..dd.'], feet: ['........', '.ll..ll.', '.bb..bb.', '.bb..bb.', '.bb..bb.', 'bbb..bbb', 'bbb..bbb', 'ttt..ttt']
}
const split = (id: string) => id.split('-') as [string, string | undefined]
const drawn = (id: string): Grid | null => { const [m, slot] = split(id); if (slot && METAL[m] && PIECE[slot]) { const [b, d, l, t] = METAL[m]!; return art(PIECE[slot]!, { b, d, l, t }) } return TOOLS[id]?.() ?? null }
const icons = new Map<string, string>()
/** A small picture of an item, as a data URL. */
export function itemIcon(id: string): string {
  const known = icons.get(id); if (known !== undefined) return known; const g = drawn(id); if (!g) return ''
  const n = Math.max(g.w, g.h), c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d')!, dx = Math.floor((n - g.w) / 2), dy = Math.floor((n - g.h) / 2); g.at.forEach((f, i) => { if (f) { x.fillStyle = f; x.fillRect(dx + i % g.w, dy + Math.floor(i / g.w), 1, 1) } }); const url = c.toDataURL(); icons.set(id, url); return url
}

// ---- shapes
/** A drawing given some thickness: one small block for each pixel. Its foot, bottom left, is at 0. */
function solid(g: Grid, size = 0.8, depth = 1): InstancedMesh {
  const on = g.at.flatMap((c, i) => c ? [[c, i % g.w, g.h - 1 - Math.floor(i / g.w)] as const] : []), m = new InstancedMesh(new BoxGeometry(size, size, depth), new MeshLambertMaterial(), on.length), at = new Matrix4(), hue = new Color()
  on.forEach(([c, x, y], i) => { m.setMatrixAt(i, at.makeTranslation((x + 0.5) * size, (y + 0.5) * size, 0)); m.setColorAt(i, hue.set(c)) }); m.frustumCulled = false; return m
}
const cube = (c: string, w: number, h: number, d: number, x = 0, y = 0, z = 0, glow = false) => { const m = new Mesh(new BoxGeometry(w, h, d), glow ? new MeshBasicMaterial({ color: c }) : new MeshLambertMaterial({ color: c })); m.position.set(x, y, z); return m }
/** One sheet for a whole suit of armour, laid out like a skin. */
function sheet(metal: string) {
  const [base, dark, light, trim] = METAL[metal]!, c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, px = (x: number, y: number, w: number, h: number, f: string) => { g.fillStyle = f; g.fillRect(x, y, w, h) }
  const plate = (b: readonly number[], from: number, to: number) => { for (const [k, [x, y, w, h]] of Object.entries(faces([...b]))) { const flat = k === 'top' || k === 'bottom', y0 = flat ? 0 : from, y1 = flat ? h : to; if (k === 'bottom') continue; if (k === 'top' && from > 0) continue; for (let j = y0; j < y1; j++) for (let i = 0; i < w; i++) { const n = (i * 73 + j * 151 + x * 31 + y * 17) % 13; px(x + i, y + j, 1, 1, !flat && j === y0 ? light : !flat && j === y1 - 1 ? trim : i === 0 || i === w - 1 || n < 2 ? dark : n > 10 ? light : base) } } }
  plate(PARTS.head, 0, 7); const [fx, fy] = faces(PARTS.head).front; g.clearRect(fx + 1, fy + 3, 6, 5); px(fx + 1, fy + 2, 6, 1, trim); px(fx + 3, fy, 2, 2, light)
  plate(PARTS.body, 0, 11); const [bx, by] = faces(PARTS.body).front; g.clearRect(bx + 3, by, 2, 1); px(bx + 2, by + 4, 4, 1, light); px(bx + 3, by + 5, 2, 2, trim); px(bx + 1, by + 8, 6, 1, dark)
  plate(PARTS.rightArm, 0, 6); plate(PARTS.jacket, 8, 12); plate(PARTS.rightLeg, 0, 9); plate(PARTS.rightPants, 7, 12)
  const t = new CanvasTexture(c); t.magFilter = t.minFilter = NearestFilter; t.generateMipmaps = false; t.colorSpace = SRGBColorSpace; return t
}
/** The moving shimmer of enchanted things. */
function shimmer() {
  const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d')!; for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { const k = Math.max(0, Math.sin((x + y) / 32 * Math.PI * 4) - 0.35) * 1.5; g.fillStyle = `rgb(${k * 150},${k * 60},${k * 235})`; g.fillRect(x, y, 1, 1) }
  const t = new CanvasTexture(c); t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = NearestFilter; t.colorSpace = SRGBColorSpace; t.repeat.set(2, 2); return t
}

/** The parts of the body things hang on. `box` cuts one block out of a sheet. */
export interface Frame { hips: Group; chest: Group; neck: Group; ra: Group; re: Group; la: Group; le: Group; rl: Group; rk: Group; ll: Group; lk: Group }
export type Cut = (part: readonly number[], from: number, to: number, texture: CanvasTexture, layer: boolean) => Mesh
export interface Now { act: Act; since: number; /** Sideways speed, in body heights per second. */ wind: number; flying: number }
export interface Gear { has(id: string): boolean; move(dt: number, now: Now): void; dispose(): void }

const BUSY: Act[] = ['write', 'think', 'climb', 'cling', 'slide', 'hang', 'pull', 'pushup', 'sleep', 'clap', 'revive', 'fly', 'yawn', 'look']
export function dressUp(r: Frame, wears: Wears, box: Cut, accent: string): Gear {
  const added: Object3D[] = [], put = (to: Object3D, o: Object3D) => { to.add(o); added.push(o); return o }, ids = new Set(Object.values(wears).filter(Boolean) as string[]), sheets = new Map<string, CanvasTexture>()
  const suit = (slot: string) => { const id = wears[slot]; if (!id) return null; const [m] = split(id); if (!METAL[m]) return null; let s = sheets.get(m); if (!s) sheets.set(m, s = sheet(m)); return s }
  const piece = (to: Group, part: readonly number[], from: number, up: number, s: CanvasTexture, y: number, sx: number, sz = sx, sy = 1.03) => { const b = box(part, from, up, s, true); b.position.y = y; b.scale.set(sx, sy, sz); put(to, b) }
  const head = suit('head'), chest = suit('chest'), legs = suit('legs'), feet = suit('feet')
  if (head) piece(r.neck, PARTS.head, 0, 8, head, 4.1, 1.15, 1.15, 1.13)
  if (chest) { piece(r.chest, PARTS.body, 0, 12, chest, 6, 1.12, 1.3); for (const a of [r.ra, r.la]) piece(a, PARTS.rightArm, 0, 6, chest, -0.8, 1.24, 1.24, 1.12) }
  if (legs) { piece(r.chest, PARTS.jacket, 8, 12, legs, 2, 1.07, 1.2); for (const [a, b] of [[r.rl, r.rk], [r.ll, r.lk]] as const) { piece(a, PARTS.rightLeg, 0, 6, legs, -3, 1.13); piece(b, PARTS.rightLeg, 6, 12, legs, -3, 1.13) } }
  if (feet) for (const b of [r.rk, r.lk]) piece(b, PARTS.rightPants, 6, 12, feet, -3.1, 1.25)

  // ---- in the hand
  const hold = new Group(); hold.position.set(0, -5.2, 0.6); let line: Group | null = null, bob: Mesh | null = null, light: PointLight | null = null, tip = new Group(), end = new Vector3(), flame: Mesh | null = null
  const tool = wears.hand && TOOLS[wears.hand] ? solid(TOOLS[wears.hand]!(), wears.hand === 'pearl' ? 0.62 : 0.82, wears.hand === 'pearl' ? 2.4 : 1) : null
  if (tool) {
    put(r.re, hold); hold.add(tool); const id = wears.hand!
    if (id === 'torch') { tool.position.set(-1.6, -2.5, 0); hold.rotation.set(1.15, 0, 0); light = new PointLight('#FFB45A', 150, 60, 1.7); light.position.set(0, 8.5, 1.5); flame = cube('#FFD978', 1.7, 1.7, 1.7, 0, 7.2, 0, true); hold.add(light, flame) }
    else if (id === 'pearl') { tool.position.set(-2.5, -2.4, 0.6); hold.position.z = 1.6 }
    else { tool.rotation.z = Math.PI / 4; tool.position.set(0, -3, 0); hold.rotation.set(id === 'rod' ? 1.75 : 1, 1.1, 0) } // the drawing leans: straight up first, then forward
    if (id === 'rod') { tip.position.set(12.4, 12.4, 0); tool.add(tip); line = new Group(); line.add(cube('#E8E8E8', 0.22, 1, 0.22, 0, -0.5)); bob = cube('#D93A3A', 1.3, 1.3, 1.3); put(r.hips, line); r.hips.add(bob); added.push(bob) }
  }
  // ---- on the back
  const cape = wears.back === 'cape' ? put(r.chest, new Group()) as Group : null
  if (cape) { cape.position.set(0, 11.6, -2.7); const deep = `#${new Color(accent).multiplyScalar(0.62).getHexString()}`; cape.add(cube(accent, 9.6, 15.5, 0.7, 0, -7.75, 0), cube(deep, 9.6, 1.4, 0.8, 0, -14.9, 0), cube(deep, 9.6, 1, 1.1, 0, -0.4, 0)) }
  const wings: Group[] = []
  if (wears.back === 'elytra') for (const s of [1, -1]) {
    const w = new Group(), g = grid(9, 17, p => { for (let y = 0; y < 17; y++) { const from = y < 2 ? 1 : 0, wide = y < 3 ? 5 + y : y < 11 ? 9 : 9 - (y - 10) * 1.1; for (let x = from; x < wide; x++) p.dot(x, y, x === from ? '#7B7692' : x > wide - 2 || y > 14 ? '#6A6580' : (x + y) % 4 === 0 ? '#A39EBA' : (x * 2 + y) % 7 === 0 ? '#DAD6E8' : '#C3BED6') } })
    const m = solid(g, 0.98, 0.7); m.position.y = -17 * 0.98; w.add(m); w.scale.x = s; w.position.set(s * 0.4, 11.4, -2.8 - (s > 0 ? 0 : 0.3)); put(r.chest, w); wings.push(w)
  }
  // ---- on the shoulder
  const bird = wears.shoulder === 'parrot' ? put(r.chest, new Group()) as Group : null, beak = new Group()
  if (bird) { bird.position.set(6.4, 12.4 + (chest ? 0.9 : 0), 0.2); beak.position.set(0, 5.2, 0.4); beak.add(cube('#D8342B', 2.4, 2.4, 2.4), cube('#4B4B4B', 0.8, 1.3, 1, 0, -0.2, 1.6), cube('#111111', 0.3, 0.6, 0.6, 1.25, 0.3, 0.5), cube('#111111', 0.3, 0.6, 0.6, -1.25, 0.3, 0.5), cube('#F2C530', 0.6, 1.4, 1, 0, 1.6, -0.4)); const tail = cube('#2C62C9', 1.4, 3.4, 0.6, 0, 0, -1.6); tail.rotation.x = 0.5; bird.add(cube('#D8342B', 2.6, 3.8, 2.6, 0, 2.2, 0), cube('#2C62C9', 0.6, 3, 2, 1.55, 2.1, -0.2), cube('#2C62C9', 0.6, 3, 2, -1.55, 2.1, -0.2), cube('#F2C530', 0.7, 0.8, 2.1, 1.55, 3, -0.2), cube('#F2C530', 0.7, 0.8, 2.1, -1.55, 3, -0.2), tail, beak) }
  // ---- out of the pocket
  const totem = ids.has('totem') ? put(r.re, solid(TOOLS.totem!(), 0.85, 1.4)) : null; if (totem) { totem.position.set(-3.2, -4.5, 1); totem.rotation.x = Math.PI; totem.position.y = -5; totem.visible = false }
  const music = ids.has('jukebox') ? put(r.hips, new Group()) as Group : null, notes: Group[] = []
  if (music) { music.add(cube('#8A5A3A', 9, 9, 9, 0, 4.5, 0), cube(BARK, 9.3, 1, 9.3, 0, 0.5, 0), cube(BARK, 9.3, 1, 9.3, 0, 8.6, 0), cube('#101010', 4, 0.3, 1, 0, 9.2, 0), cube('#3A2416', 4, 4, 0.3, 0, 4.5, 4.5), cube(accent, 1.4, 1.4, 0.4, 0, 4.5, 4.6, true)); for (const c of [accent, '#7CE07C', '#6FB6FF']) { const n = new Group(); n.add(cube(c, 1.6, 1.3, 0.8, 0, 0, 0, true), cube(c, 0.6, 3.6, 0.8, 0.6, 1.8, 0, true), cube(c, 1.6, 0.7, 0.8, 1.2, 3.4, 0, true)); music.add(n); notes.push(n) } music.position.set(14.5, -12, -3); music.visible = false }

  // ---- enchanted
  let glint: CanvasTexture | null = null
  if (wears.magic === 'book') { glint = shimmer(); for (const o of added) o.traverse(m => { if (m instanceof Mesh && m.material instanceof MeshLambertMaterial) { m.material.emissive.set('#FFFFFF'); m.material.emissiveMap = glint } }) }

  let sway = 0, open = 0, held = 1, shown = 0, clock = 0
  return {
    has: id => ids.has(id),
    move(dt, { act, since, wind, flying }) {
      clock += dt; const soft = (k: number) => 1 - Math.exp(-dt * k)
      if (glint) glint.offset.set(clock * 0.16, clock * 0.23)
      held += ((BUSY.includes(act) ? 0 : 1) - held) * soft(16); hold.scale.setScalar(Math.max(0.001, held)); hold.visible = held > 0.03
      if (light) light.intensity = 150 * held * (0.88 + Math.sin(clock * 11) * 0.07 + Math.sin(clock * 17.3) * 0.05); if (flame) { flame.rotation.y = clock * 2; flame.scale.setScalar(0.9 + Math.sin(clock * 13) * 0.14) }
      sway += (Math.min(1.15, Math.abs(wind) * 0.42) + (act === 'fall' || act === 'air' || act === 'held' ? 0.5 : 0) - sway) * soft(6); if (cape) cape.rotation.x = 0.09 + sway + Math.sin(clock * (2 + sway * 6)) * (0.025 + sway * 0.05) - (act === 'sit' || act === 'write' || act === 'fish' ? 0.05 : 0)
      open += (flying - open) * soft(9); wings.forEach((w, i) => { const s = i ? -1 : 1, beat = Math.sin(clock * 5) * 0.09 * open; w.rotation.set(0.12 + sway * 0.25 * (1 - open) + open * 0.18, s * -0.2 * open, s * (0.13 + sway * 0.1 + open * 1.12 + beat)) })
      if (bird) { const look = Math.sin(clock * 0.7) + Math.sin(clock * 0.31) * 0.8; beak.rotation.set(act === 'dance' ? Math.sin(clock * 12) * 0.35 : 0, Math.round(look * 1.6) * 0.45, 0); bird.position.y = 12.4 + (chest ? 0.9 : 0) + (act === 'dance' || act === 'happy' ? Math.abs(Math.sin(clock * 6)) * 0.9 : 0); bird.visible = act !== 'sleep' }
      if (line && bob) { const on = act === 'fish' && since > 0.6, long = on ? Math.min(1, (since - 0.6) / 0.7) : 0, pull = since % 6 > 5.2 ? Math.sin((since % 6 - 5.2) / 0.8 * Math.PI) : 0; line.visible = bob.visible = on; if (on) { r.hips.worldToLocal(tip.getWorldPosition(end)); const l = (end.y + 9) * long - pull * 4; line.position.copy(end); line.scale.y = Math.max(0.01, l); bob.position.set(end.x, end.y - l, end.z) } }
      if (totem) totem.visible = act === 'revive'
      if (music) { shown += ((act === 'dance' ? 1 : 0) - shown) * soft(10); music.visible = shown > 0.02; music.scale.setScalar(Math.max(0.001, shown)); notes.forEach((n, i) => { const q = (clock * 0.55 + i / 3) % 1; n.position.set(Math.sin(q * 7 + i * 2) * 3, 11 + q * 15, 1); n.scale.setScalar(Math.max(0.01, Math.sin(q * Math.PI))) }) }
    },
    dispose() { for (const o of added) { o.removeFromParent(); o.traverse(m => { if (m instanceof Mesh) { m.geometry.dispose(); for (const x of [m.material].flat() as MeshLambertMaterial[]) x.dispose(); if (m instanceof InstancedMesh) m.dispose() } }) } for (const s of sheets.values()) s.dispose(); glint?.dispose() }
  }
}
