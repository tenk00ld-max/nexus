/** The other side of the hole: two facing whirlpools, the camera flies to the middle, and King is there, floating. */
import { figure, loadSkin } from '@nexus/buddy'
import { AdditiveBlending, AmbientLight, AnimationMixer, Box3, BufferAttribute, BufferGeometry, DirectionalLight, DoubleSide, Group, Mesh, PerspectiveCamera, Points, PointsMaterial, Scene, ShaderMaterial, TextureLoader, Vector3, WebGLRenderer, type Object3D } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import kingSkin from './assets/king.png?inline'
import model from './assets/spirals.glb?inline'
import spiralPicture from './assets/spiral.jpg?inline'
import glowPicture from './assets/glow.png?inline'

export type KingAct = 'arrive' | 'talk' | 'scold' | 'cheer' | 'sigh'
export interface Dimension { act(a: KingAct): void; /** The hole takes everything back. */ leave(): void; destroy(): void }

// The model's discs lie in its x-z plane. Its own pictures are laid flat on them and turn with each ring.
const VERTEX = 'varying vec2 at; void main() { at = position.xz * vec2(length(modelMatrix[0].xyz), length(modelMatrix[2].xyz)) / 10.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }'
const FRAGMENT = `precision highp float; varying vec2 at; uniform sampler2D spiral, glow; uniform float time, centre;
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
void main() {
  float r = length(at);
  vec3 c = texture2D(spiral, at * .5 + .5).rgb * mix(.3, 1., smoothstep(.06, .45, r)); // the picture's white heart would blind
  vec2 g = at * 70., cell = floor(g); float dot_ = step(.8, hash(cell)) * smoothstep(.32, .12, length(fract(g) - .5));
  c += dot_ * (.55 + .45 * sin(time * 3. + hash(cell + 7.) * 6.28)) * .6;
  c += texture2D(glow, at * 2.6 + .5).rgb * step(r, .19) * .9;
  gl_FragColor = vec4(c * centre, 1.);
}`

const bytes = (url: string) => Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), c => c.charCodeAt(0)).buffer

export async function openDimension(canvas: HTMLCanvasElement, calm: boolean): Promise<Dimension> {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5)); renderer.setClearColor('#05020c'); renderer.autoClear = false
  const world = new Scene(), cam = new PerspectiveCamera(62, 1, 0.05, 400), front = new Scene(), eye = new PerspectiveCamera(24, 1, 10, 900)
  const gltf = await new GLTFLoader().parseAsync(bytes(model), '')
  const materials: ShaderMaterial[] = [], loader = new TextureLoader(), [spiral, glow] = await Promise.all([loader.loadAsync(spiralPicture), loader.loadAsync(glowPicture)])
  const mixer = new AnimationMixer(gltf.scene); for (const a of gltf.animations) mixer.clipAction(a).play()
  gltf.scene.traverse(o => {
    if (!(o instanceof Mesh)) return
    const m = new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, side: DoubleSide, uniforms: { spiral: { value: spiral }, glow: { value: glow }, time: { value: 0 }, centre: { value: 1 } } })
    o.material = m; materials.push(m)
  })
  // Centred, its axis towards the camera, ten units wide.
  const box = new Box3().setFromObject(gltf.scene), mid = box.getCenter(new Vector3()), size = box.getSize(new Vector3()), k = 20 / Math.max(size.x, size.z)
  const holder = new Group(), turned = new Group(); gltf.scene.position.copy(mid).negate(); turned.add(gltf.scene); turned.rotation.x = Math.PI / 2; turned.scale.setScalar(k); holder.add(turned); world.add(holder)
  const half = Math.max(2.5, size.y * k / 2)

  const dust = new BufferGeometry(), count = 900, at = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) { const a = Math.random() * 6.283, r = 0.6 + Math.random() * 11; at.set([Math.cos(a) * r, Math.sin(a) * r, (Math.random() - 0.5) * 50], i * 3) }
  dust.setAttribute('position', new BufferAttribute(at, 3))
  const stars = new Points(dust, new PointsMaterial({ color: '#cfefff', size: 0.035, transparent: true, opacity: 0.8, blending: AdditiveBlending, depthWrite: false })); world.add(stars)

  const king = figure(await loadSkin(kingSkin)), body = new Group(); body.add(king.root); king.root.position.y = -16; front.add(body)
  const sun = new DirectionalLight('#fff6ee', 2.2), rim = new DirectionalLight('#7ad8ff', 2.6), under = new DirectionalLight('#ff4fd0', 1.6)
  sun.position.set(-20, 40, 60); rim.position.set(50, 10, -20); under.position.set(-30, -40, 10); front.add(new AmbientLight('#ffffff', 1.3), sun, rim, under)

  let act: KingAct = 'arrive', since = 0, time = 0, last = 0, leaving = 0, frame = 0
  const smooth = (x: number) => { const v = Math.max(0, Math.min(1, x)); return v * v * (3 - 2 * v) }
  const resize = () => { renderer.setSize(innerWidth, innerHeight, false); cam.aspect = eye.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); eye.updateProjectionMatrix() }
  const tick = (now: number) => {
    frame = requestAnimationFrame(tick)
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now; time += dt; since += dt; if (leaving) leaving += dt
    const fly = calm ? 1 : smooth(time / 4.2), out = leaving ? smooth((leaving - 0.01) / 1.8) : 0
    // In from far away, to the middle of the two whirlpools.
    cam.position.set(Math.sin(time * 0.21) * 0.35 * fly, Math.cos(time * 0.17) * 0.25 * fly, half * 0.55 + (1 - fly) * 34 - out * (half * 1.4))
    cam.lookAt(0, 0, -half); cam.rotation.z += (1 - fly) * 3.2 + out * out * 7; cam.fov = 62 + (1 - fly) * 30 + out * 90; cam.updateProjectionMatrix()
    mixer.update(dt * (1 + out * 12))
    for (const m of materials) { m.uniforms.time!.value = time + out * out * 40; m.uniforms.centre!.value = 1 - smooth((out - 0.7) / 0.3) }
    stars.rotation.z = time * 0.04 + out * 6
    // King: flying, and talking with his hands.
    const come = smooth((time - 3.1) / 1.4), wide = innerWidth / innerHeight
    eye.position.set(0, 0, 170); eye.lookAt(0, 0, 0)
    body.position.set(-Math.min(20, wide * 11) * (act === 'cheer' ? 0.75 : 1) + (1 - come) * -70, Math.sin(time * 1.6) * 1.6 + (1 - come) * 30 - 3, 0)
    body.scale.setScalar(Math.max(0.001, come * (1 - out))); body.rotation.z = Math.sin(time * 0.9) * 0.06 + out * out * 14 + (1 - come) * 2
    body.position.multiplyScalar(1 - out)
    king.root.rotation.y = 0.42 + Math.sin(time * 0.7) * 0.12
    const beat = Math.sin(time * 9), say = since < 2.6 ? 1 : 0
    let ra = [0.15, 0, -0.55], la = [0.15, 0, 0.55], re = -0.35, le = -0.35, head = [0, -0.25, 0]
    if (act === 'talk') { ra = [-0.9 + beat * 0.16 * say, 0, -0.35]; re = -0.9 }
    if (act === 'scold') { ra = [-1.7 + beat * 0.22 * say, 0, -0.1]; re = -0.25; la = [0, 0, 0.75]; le = -1.6; head = [0.14, -0.2, Math.sin(time * 6) * 0.07 * say] }
    if (act === 'cheer') { ra = [-0.2, 0, -2.5 + beat * 0.12]; la = [-0.2, 0, 2.5 - beat * 0.12]; re = le = -0.2; head = [-0.18, -0.25, 0] }
    if (act === 'sigh') { ra = [0.1, 0, -0.15]; la = [0.1, 0, 0.15]; head = [0.45, -0.2, Math.sin(time * 4) * 0.12 * say] }
    const ease = 1 - Math.exp(-dt * 9), to = (o: Object3D, x: number, y: number, z: number) => { o.rotation.x += (x - o.rotation.x) * ease; o.rotation.y += (y - o.rotation.y) * ease; o.rotation.z += (z - o.rotation.z) * ease }
    to(king.ra, ra[0]!, ra[1]!, ra[2]!); to(king.la, la[0]!, la[1]!, la[2]!); to(king.re, re, 0, 0); to(king.le, le, 0, 0); to(king.neck, head[0]!, head[1]!, head[2]!)
    to(king.chest, 0.12, 0, 0); to(king.rl, 0.35 + Math.sin(time * 1.9) * 0.14, 0, -0.06); to(king.ll, 0.12 - Math.sin(time * 1.9) * 0.14, 0, 0.06); to(king.rk, 0.55, 0, 0); to(king.lk, 0.25, 0, 0)
    renderer.clear(); renderer.render(world, cam); renderer.clearDepth(); renderer.render(front, eye)
  }
  resize(); addEventListener('resize', resize); frame = requestAnimationFrame(tick)
  return {
    act(a) { act = a; since = 0 },
    leave() { leaving = 0.001 },
    destroy() {
      cancelAnimationFrame(frame); removeEventListener('resize', resize)
      for (const s of [world, front]) s.traverse(o => { const m = o as Mesh; m.geometry?.dispose(); if (m.material) for (const x of [m.material].flat()) x.dispose() })
      spiral.dispose(); glow.dispose(); renderer.dispose(); renderer.forceContextLoss()
    }
  }
}
