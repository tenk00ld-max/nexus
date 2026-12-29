import { FRAGMENT, VERTEX } from './shader.ts'

export interface BlackHoleOptions {
  /** Where the hole sits, as a share of the width and height from the bottom left. */
  center?: [number, number]
  zoom?: number
  /** Height of the camera above the disk, radians. */
  tilt?: number
  roll?: number
  stars?: number
  /** Extra light for a moment, 0 to 2. */
  flare?: number
  accent?: string
  glow?: string
  /** False draws one still frame. */
  animate?: boolean
  /** Largest number of pixels drawn; the browser scales the result up. */
  maxPixels?: number
  /** The view leans slightly towards the pointer. */
  pointer?: boolean
  /** Colour behind the wallpaper, and how much of the wallpaper's own light is kept, 0 to 1. Only used with `wall`. */
  ground?: string
  light?: number
}
export interface BlackHole { set(o: BlackHoleOptions): void; /** Cheap change for every frame: position, size, light. */ move(o: Pick<BlackHoleOptions, 'center' | 'zoom' | 'tilt' | 'roll' | 'flare'>): void; /** A picture that fills the window behind the canvas. The hole bends it; null gives a clear background back. */ wall(picture: HTMLCanvasElement | null): void; destroy(): void; /** False when WebGL is missing. */ ok: boolean }

const rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number]

export function mountBlackHole(canvas: HTMLCanvasElement, options: BlackHoleOptions = {}): BlackHole {
  let o = options
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' })
  const none = { ok: false, set() {}, move() {}, wall() {}, destroy() {} }
  if (!gl) return none
  const compile = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s }
  let u: Record<string, WebGLUniformLocation | null> = {}
  const setup = () => {
    const prog = gl.createProgram()!; gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERTEX)); gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAGMENT)); gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false
    gl.useProgram(prog); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const p = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0)
    u = Object.fromEntries(['size', 'center', 'tilt', 'time', 'zoom', 'stars', 'roll', 'flare', 'accent', 'glow', 'hot', 'wall', 'lens', 'frame', 'ground', 'light'].map(n => [n, gl.getUniformLocation(prog, n)]))
    hung = null; return true
  }
  let picture: HTMLCanvasElement | null = null, hung: WebGLTexture | null = null, box = canvas.getBoundingClientRect()
  const hang = () => {
    if (!picture) return
    if (!hung) { hung = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, hung); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]] as const) gl.texParameteri(gl.TEXTURE_2D, k, v) }
    gl.bindTexture(gl.TEXTURE_2D, hung); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, picture)
  }
  if (!setup()) return none

  // Without a real graphics card the processor draws every ray: far fewer of them, far less often.
  const info = gl.getExtension('WEBGL_debug_renderer_info'), weak = /swiftshader|llvmpipe|software|basic render/i.test(String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)))
  const calm = matchMedia('(prefers-reduced-motion: reduce)')
  let frame = 0, visible = true, quality = weak ? 0.08 : 1, last = 0, slow = 0, fast = 0, tries = weak ? 2 : 0, age = 0, clock = 40, lean = [0, 0] as [number, number], aim = [0, 0] as [number, number]
  const moving = () => o.animate !== false && !calm.matches
  const resize = () => {
    box = canvas.getBoundingClientRect(); const dpr = Math.min(devicePixelRatio || 1, 2), w = box.width * dpr, h = box.height * dpr
    const k = Math.min(1, Math.sqrt((o.maxPixels ?? 900_000) * quality / Math.max(1, w * h)))
    canvas.width = Math.max(1, Math.round(w * k)); canvas.height = Math.max(1, Math.round(h * k))
  }
  const draw = () => {
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.uniform2f(u.size!, canvas.width, canvas.height); gl.uniform2f(u.center!, ...(o.center ?? [0.5, 0.5]))
    gl.uniform2f(u.tilt!, (o.tilt ?? 0.13) + lean[1] * 0.05, lean[0] * 0.12); gl.uniform1f(u.time!, clock)
    gl.uniform1f(u.zoom!, o.zoom ?? 1); gl.uniform1f(u.stars!, o.stars ?? 0); gl.uniform1f(u.roll!, o.roll ?? -0.16); gl.uniform1f(u.flare!, o.flare ?? 0)
    gl.uniform3f(u.accent!, ...rgb(o.accent ?? '#FF7628')); gl.uniform3f(u.glow!, ...rgb(o.glow ?? '#FF963D')); gl.uniform3f(u.hot!, 1, 0.93, 0.84)
    gl.uniform1f(u.lens!, picture ? 1 : 0); gl.uniform4f(u.frame!, box.left / innerWidth, 1 - box.bottom / innerHeight, box.width / innerWidth, box.height / innerHeight); gl.uniform3f(u.ground!, ...rgb(o.ground ?? '#000000')); gl.uniform1f(u.light!, o.light ?? 1); gl.uniform1i(u.wall!, 0)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  const tick = (now: number) => {
    frame = requestAnimationFrame(tick)
    const dt = now - last; if (dt < (weak ? 120 : 30)) return // about 30 pictures a second is enough for slow gas
    if (last && dt < 6000) { clock += Math.min(dt, 100) / 1000; age += dt; if (dt > 170 && !weak) slow += 4; else if (age > 2500) { slow = dt > 60 ? slow + 1 : Math.max(0, slow - 0.5); fast = dt < 42 ? fast + 1 : 0 } }
    last = now
    // Start-up is always slow: judge the PC after it, and try a finer picture again when there is room.
    if (slow > 12 && quality > 0.1) { quality *= dt > 170 ? 0.4 : 0.7; if (dt > 170) tries = 2; slow = fast = 0; resize() } else if (fast > 240 && quality < 1 && tries < 2) { quality = Math.min(1, quality / 0.7); fast = 0; tries++; resize() }
    if (picture) box = canvas.getBoundingClientRect() // the picture stays still when a side pane slides
    lean = [lean[0] + (aim[0] - lean[0]) * 0.05, lean[1] + (aim[1] - lean[1]) * 0.05]; draw()
  }
  const update = () => {
    cancelAnimationFrame(frame); frame = 0; last = 0
    if (moving() && visible && !document.hidden) frame = requestAnimationFrame(tick); else draw()
  }
  const point = (e: PointerEvent) => { if (o.pointer) aim = [e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1] }
  const sizes = new ResizeObserver(() => { resize(); draw() }), seen = new IntersectionObserver(([e]) => { visible = !!e?.isIntersecting; update() })
  const lost = (e: Event) => { e.preventDefault(); cancelAnimationFrame(frame) }, back = () => { if (setup()) { hang(); update() } }
  sizes.observe(canvas); seen.observe(canvas); addEventListener('pointermove', point, { passive: true })
  document.addEventListener('visibilitychange', update); calm.addEventListener('change', update)
  canvas.addEventListener('webglcontextlost', lost); canvas.addEventListener('webglcontextrestored', back)
  resize(); update()
  return {
    ok: true,
    set(n) { o = { ...o, ...n }; resize(); update() },
    wall(p) { picture = p; hang(); if (!moving()) draw() },
    move(n) { o = { ...o, ...n }; if (!moving()) draw() },
    destroy() {
      cancelAnimationFrame(frame); sizes.disconnect(); seen.disconnect(); removeEventListener('pointermove', point)
      document.removeEventListener('visibilitychange', update); calm.removeEventListener('change', update)
      canvas.removeEventListener('webglcontextlost', lost); canvas.removeEventListener('webglcontextrestored', back)
    }
  }
}

/** The mark: the ring of bent light, heavier on the side that turns towards us, cut by the disk. */
export const MARK_VIEWBOX = '0 0 64 64'
export const MARK = {
  ring: 'M32.500 11.500a20.500 20.500 0 1 0 0 41 20.500 20.500 0 0 0 0-41Zm-1.300 4.600a16.700 16.700 0 1 1 0 33.400 16.700 16.700 0 0 1 0-33.400Z',
  disk: 'M0 27.600C12 27.400 24 29.600 36 32.200c10.500 2.300 19.500 4.300 28 7.800-9.500.3-19.500-.6-30-2.900C21.800 34.500 10.500 31.300 0 27.600Z'
}
export const markSvg = (size: number | string = 64) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${MARK_VIEWBOX}" width="${size}" height="${size}" aria-hidden="true"><path fill="#FF7628" fill-rule="evenodd" d="${MARK.ring}"/><path fill="#FF963D" stroke="#080808" stroke-width="1.600" paint-order="stroke" d="${MARK.disk}"/></svg>`
