import type { Theme } from '@nexus/core'

/** The wallpaper as it is on screen: cropped to the window and blurred. The black hole bends this very picture, so no seam can show. */
let picture: HTMLCanvasElement | null = null
const listeners = new Set<(c: HTMLCanvasElement | null) => void>()
export const onWallpaper = (f: (c: HTMLCanvasElement | null) => void) => { listeners.add(f); f(picture); return () => { listeners.delete(f) } }
const tell = (c: HTMLCanvasElement | null) => { picture = c; listeners.forEach(f => f(c)) }

export function paintWallpaper(canvas: HTMLCanvasElement, image: HTMLImageElement, blur: Theme['wallpaperBlur']) {
  const box = { w: Math.max(1, innerWidth), h: Math.max(1, innerHeight) }, k = Math.min(devicePixelRatio || 1, 2560 / box.w, 2560 / box.h, blur > 8 ? 0.6 : 9)
  const w = canvas.width = Math.round(box.w * k), h = canvas.height = Math.round(box.h * k), c = canvas.getContext('2d')!, b = blur * k
  // Blur pulls in what lies past the edges: draw a little larger so nothing dark comes in.
  const s = Math.max((w + b * 4) / image.naturalWidth, (h + b * 4) / image.naturalHeight), iw = image.naturalWidth * s, ih = image.naturalHeight * s
  c.filter = b > 0.2 ? `blur(${b}px)` : 'none'; c.drawImage(image, (w - iw) / 2, (h - ih) / 2, iw, ih); tell(canvas)
}
export const forgetWallpaper = () => tell(null)
