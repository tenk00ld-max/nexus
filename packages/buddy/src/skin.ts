/** Minecraft skins: reading, repairing old ones, and the NEXUS default. */
export interface Skin { image: HTMLCanvasElement; /** Thin arms, three pixels wide. */ slim: boolean }
type Box = [u: number, v: number, w: number, h: number, d: number]
export const PARTS = { head: [0, 0, 8, 8, 8], hat: [32, 0, 8, 8, 8], body: [16, 16, 8, 12, 4], jacket: [16, 32, 8, 12, 4], rightArm: [40, 16, 4, 12, 4], rightSleeve: [40, 32, 4, 12, 4], leftArm: [32, 48, 4, 12, 4], leftSleeve: [48, 48, 4, 12, 4], rightLeg: [0, 16, 4, 12, 4], rightPants: [0, 32, 4, 12, 4], leftLeg: [16, 48, 4, 12, 4], leftPants: [0, 48, 4, 12, 4] } satisfies Record<string, Box>
/** Where each face of a box sits on the sheet, as x, y, width, height. */
export const faces = ([u, v, w, h, d]: Box | number[]) => ({ right: [u!, v! + d!, d!, h!], front: [u! + d!, v! + d!, w!, h!], left: [u! + d! + w!, v! + d!, d!, h!], back: [u! + 2 * d! + w!, v! + d!, w!, h!], top: [u! + d!, v!, w!, d!], bottom: [u! + d! + w!, v!, w!, d!] }) as Record<'right' | 'front' | 'left' | 'back' | 'top' | 'bottom', [number, number, number, number]>

const sheet = (n: number) => { const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true })!; g.imageSmoothingEnabled = false; return { c, g } }

export async function loadSkin(src: string): Promise<Skin> {
  const i = new Image(); i.crossOrigin = 'anonymous'; i.src = src; await i.decode()
  const s = i.width / 64; if (!Number.isInteger(s) || s < 1 || s > 8 || (i.height !== i.width && i.height !== i.width / 2)) throw new Error('not-a-skin')
  const { c, g } = sheet(i.width); g.drawImage(i, 0, 0)
  if (i.height === i.width) return { image: c, slim: g.getImageData(54 * s, 20 * s, 1, 1).data[3] === 0 }
  // Some old files have no transparency, so the hat is a solid block. Minecraft hides it, and so does this.
  const hat = g.getImageData(32 * s, 0, 32 * s, 16 * s).data; let solid = true; for (let k = 3; k < hat.length; k += 4) if (hat[k]! < 128) { solid = false; break }
  if (solid) g.clearRect(32 * s, 0, 32 * s, 16 * s)
  // Skins from before 2014 have one arm and one leg: the other side is their mirror image.
  for (const [from, to] of [[PARTS.rightArm, PARTS.leftArm], [PARTS.rightLeg, PARTS.leftLeg]] as const) {
    const a = faces(from), b = faces(to)
    for (const [x, y] of [['right', 'left'], ['left', 'right'], ['front', 'front'], ['back', 'back'], ['top', 'top'], ['bottom', 'bottom']] as const) {
      const [fx, fy, w, h] = a[x], [tx, ty] = b[y]; g.save(); g.translate((tx + w) * s, ty * s); g.scale(-1, 1); g.drawImage(i, fx * s, fy * s, w * s, h * s, 0, 0, w * s, h * s); g.restore()
    }
  }
  return { image: c, slim: false }
}

/** A small astronaut: white suit, visor lit by the ring of the black hole. */
export function nexusSkin(accent = '#FF7628', glow = '#FF963D'): Skin {
  const { c, g } = sheet(64), px = (x: number, y: number, w: number, h: number, f: string) => { g.fillStyle = f; g.fillRect(x, y, w, h) }
  const coat = (b: Box, base: string, dark: string) => { for (const [k, [x, y, w, h]] of Object.entries(faces(b))) { px(x, y, w, h, base); if (k === 'bottom') px(x, y, w, h, dark); else for (let i = 0; i < w * h; i++) if ((i * 7919 + x * 31 + y * 17) % 11 < 2) px(x + (i % w), y + Math.floor(i / w), 1, 1, dark) } }
  coat(PARTS.head, '#E9E9E9', '#DADADA'); for (const p of ['body', 'rightArm', 'leftArm', 'rightLeg', 'leftLeg'] as const) coat(PARTS[p], '#D6D6D6', '#C6C6C6')
  const [hx, hy] = faces(PARTS.head).front; px(hx, hy + 1, 8, 6, '#050505'); px(hx + 1, hy, 6, 1, '#6E6E6E')
  px(hx + 2, hy + 3, 1, 2, '#FFE9D2'); px(hx + 5, hy + 3, 1, 2, '#FFE9D2'); px(hx, hy + 6, 8, 1, accent)
  for (const f of ['right', 'left', 'back'] as const) { const [x, y] = faces(PARTS.head)[f]; px(x, y + 6, 8, 1, accent); px(x + 2, y + 2, 4, 2, '#8A8A8A') }
  const [bx, by] = faces(PARTS.body).front; for (const [x, y] of [[3, 2], [4, 2], [2, 3], [5, 3], [2, 4], [5, 4], [3, 5], [4, 5]] as const) px(bx + x, by + y, 1, 1, accent); px(bx + 1, by + 3, 1, 1, glow); px(bx + 6, by + 4, 1, 1, glow); px(bx, by + 10, 8, 1, '#6E6E6E'); px(bx + 3, by + 10, 2, 1, glow)
  const [kx, ky] = faces(PARTS.body).back; px(kx + 1, ky + 1, 6, 8, '#8A8A8A'); px(kx + 2, ky + 2, 1, 6, accent); px(kx + 5, ky + 2, 1, 6, accent)
  for (const p of ['rightArm', 'leftArm', 'rightLeg', 'leftLeg'] as const) for (const f of ['right', 'front', 'left', 'back'] as const) { const [x, y, w] = faces(PARTS[p])[f]; px(x, y + 8, w, 1, accent); px(x, y + 9, w, 3, '#6E6E6E') }
  return { image: c, slim: false }
}
