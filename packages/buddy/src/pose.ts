/** Joint angles in radians, distances in skin pixels. Everything not named rests at 0. */
export const JOINTS = ['up', 'pitch', 'roll', 'lean', 'twist', 'headX', 'headY', 'headZ', 'raX', 'raY', 'raZ', 'reX', 'laX', 'laY', 'laZ', 'leX', 'rlX', 'rlZ', 'rkX', 'llX', 'llZ', 'lkX', 'yaw', 'squash'] as const
export type Joint = (typeof JOINTS)[number]
export type Pose = Partial<Record<Joint, number>>
export type Act = 'idle' | 'walk' | 'run' | 'think' | 'write' | 'sit' | 'sleep' | 'wave' | 'happy' | 'sad' | 'crouch' | 'air' | 'fall' | 'held' | 'land' | 'stretch' | 'dance' | 'climb' | 'cling' | 'slide' | 'hang' | 'pull' | 'look' | 'yawn' | 'pushup' | 'spin' | 'knock' | 'clap' | 'fly' | 'throw' | 'mine' | 'slash' | 'fish' | 'revive'

const { sin, cos, abs, PI, max, min } = Math
const beat = (t: number, hz: number, shift = 0) => sin(t * hz * 2 * PI + shift)
const ease = (x: number) => { const k = max(0, min(1, x)); return k * k * (3 - 2 * k) }

/** Where every joint wants to be, `t` seconds into an act. The body then glides there, so acts blend by themselves. */
export function pose(act: Act, t: number, speed = 1): Pose {
  const breath = beat(t, 0.28)
  switch (act) {
    case 'idle': return { up: breath * 0.12, lean: 0.02 + breath * 0.012, raZ: -0.07 - breath * 0.025, laZ: 0.07 + breath * 0.025, raX: beat(t, 0.14) * 0.06, laX: -beat(t, 0.14) * 0.06, reX: -0.12, leX: -0.12, twist: beat(t, 0.09) * 0.07, roll: beat(t, 0.07) * 0.025, rlZ: -0.04, llZ: 0.04 }
    case 'walk': case 'run': {
      const run = act === 'run', w = t * (run ? 11.5 : 7.4) * speed, k = run ? 0.95 : 0.58, s = sin(w), c = cos(w)
      return { up: abs(c) * (run ? 1.7 : 0.7) - 0.4, lean: run ? 0.3 : 0.07, twist: s * (run ? 0.26 : 0.15), roll: s * 0.03, headY: -s * 0.12, headX: run ? -0.16 : 0,
        rlX: -s * k, llX: s * k, rkX: max(0, c) * (run ? 1.5 : 0.85) + 0.08, lkX: max(0, -c) * (run ? 1.5 : 0.85) + 0.08,
        raX: s * k * 0.95, laX: -s * k * 0.95, reX: -(run ? 1.35 : 0.35) - abs(s) * 0.2, leX: -(run ? 1.35 : 0.35) - abs(s) * 0.2, raZ: -0.1, laZ: 0.1 }
    }
    case 'think': { const nod = beat(t, 0.2); return { up: breath * 0.12, roll: 0.045, twist: 0.16, headX: -0.16 + nod * 0.06, headY: 0.34 + beat(t, 0.11) * 0.26, headZ: 0.12, raX: -0.95, raZ: 0.3, reX: -2.0 + max(0, beat(t, 1.6)) * 0.07, laX: -0.62, laZ: -0.4, leX: -1.25, rlZ: -0.06, llZ: 0.09, llX: -0.1, lkX: 0.12 + max(0, beat(t, 1.4)) * 0.05 } }
    case 'write': { const look = max(0, beat(t, 0.13) - 0.75) * 3; return { up: -9.6 + breath * 0.08, rlX: -1.48, llX: -1.48, rkX: 1.3 + beat(t, 0.33) * 0.16, lkX: 1.3 - beat(t, 0.33) * 0.16, rlZ: -0.07, llZ: 0.07, lean: 0.2, headX: 0.3 - look * 0.4, headY: beat(t, 0.4) * 0.1, raX: -0.82 + beat(t, 4.6) * 0.075, laX: -0.82 + beat(t, 5.3, 1.7) * 0.075, reX: -0.62, leX: -0.62, raZ: 0.16 + beat(t, 0.7) * 0.05, laZ: -0.16 + beat(t, 0.6) * 0.05 } }
    case 'sit': return { up: -9.6 + breath * 0.1, rlX: -1.48, llX: -1.48, rkX: 1.35 + beat(t, 0.5) * 0.4, lkX: 1.35 - beat(t, 0.5) * 0.4, rlZ: -0.08, llZ: 0.08, lean: -0.13, raX: 0.42, laX: 0.42, raZ: -0.22, laZ: 0.22, headZ: beat(t, 0.12) * 0.08 }
    case 'sleep': return { up: -9.7 + breath * 0.18, pitch: -PI / 2, headX: 0.22 + breath * 0.02, raX: -2.75, reX: -2.1, raZ: 0.2, laX: -0.35 + breath * 0.04, leX: -0.95, laZ: -0.22, rlX: -0.55, rkX: 1.0, llX: -0.05, lkX: 0.06, squash: breath * 0.012 }
    case 'wave': return { up: breath * 0.1, roll: 0.05, headZ: -0.13, headX: -0.06, raZ: -2.45 + beat(t, 0.4) * 0.05, reX: 0, raX: 0, raY: beat(t, 2.1) * 0.5, twist: -0.06 + beat(t, 2.1) * 0.03, laZ: 0.12, leX: -0.2, rlZ: -0.05, llZ: 0.05 }
    case 'happy': { const j = (t * 1.5) % 1, h = sin(min(1, j / 0.72) * PI), low = j > 0.72 ? sin((j - 0.72) / 0.28 * PI) : 0; return { up: h * 7 - low * 1.6, squash: h * 0.05 - low * 0.14, raZ: -2.65 + h * 0.3, laZ: 2.65 - h * 0.3, headX: -0.2, rlX: h * 0.35 - low * 0.5, llX: h * 0.5 - low * 0.5, rkX: h * 0.9 + low, lkX: h * 1.1 + low, twist: beat(t, 0.75) * 0.2 } }
    case 'sad': return { up: -0.5, lean: 0.24, headX: 0.5 + breath * 0.04, headY: beat(t, 0.35) * 0.16, raX: -0.14, laX: -0.14, raZ: 0.05, laZ: -0.05, reX: -0.1, leX: -0.1, rlX: max(0, beat(t, 0.5)) * -0.2, rkX: max(0, beat(t, 0.5)) * 0.35 }
    case 'crouch': case 'land': { const k = act === 'land' ? 1 - ease(t / 0.32) : 1; return { up: -3.4 * k, lean: 0.42 * k, rlX: -0.85 * k, llX: -0.85 * k, rkX: 1.5 * k, lkX: 1.5 * k, raX: 0.75 * k, laX: 0.75 * k, reX: -0.3, leX: -0.3, squash: -0.09 * k, headX: -0.25 * k } }
    case 'air': return { raX: -2.2, laX: -2.0, raZ: -0.35, laZ: 0.35, reX: -0.3, leX: -0.3, rlX: -0.75, rkX: 1.1, llX: 0.35, lkX: 0.5, lean: 0.12, headX: -0.15, squash: 0.05 }
    case 'fall': return { raZ: -2.1 + beat(t, 3.1) * 0.45, laZ: 2.1 + beat(t, 3.4) * 0.45, rlX: beat(t, 2.4) * 0.6, llX: -beat(t, 2.4) * 0.6, rkX: 0.6, lkX: 0.6, headX: 0.2, squash: 0.05 }
    case 'held': return { raZ: -2.9, laZ: 2.9, raX: beat(t, 0.8) * 0.1, laX: -beat(t, 0.8) * 0.1, rlX: beat(t, 0.9) * 0.28, llX: -beat(t, 0.9) * 0.28, rkX: 0.35, lkX: 0.35, headX: -0.12, squash: 0.04 }
    case 'stretch': { const k = ease(t / 0.7) * ease((2.4 - t) / 0.6); return { up: k * 0.5, squash: k * 0.05, raZ: -2.95 * k, laZ: 2.95 * k, reX: -0.25 * k, leX: -0.25 * k, headX: -0.35 * k, lean: -0.13 * k, roll: k * beat(t, 0.45) * 0.09 } }
    // On a wall, seen from the side: hands and feet take turns.
    case 'climb': { const s = sin(t * 9.5 * speed), a = max(0, s), b = max(0, -s); return { up: abs(cos(t * 9.5 * speed)) * 0.9, lean: 0.1, headX: -0.42, raX: -2.25 - a * 0.65, laX: -2.25 - b * 0.65, reX: -0.35 - b * 0.7, leX: -0.35 - a * 0.7, rlX: -0.55 - b * 0.75, llX: -0.55 - a * 0.75, rkX: 0.85 + b * 0.55, lkX: 0.85 + a * 0.55, twist: s * 0.12 } }
    // Resting on a wall: one hand lets go, for the view.
    case 'cling': return { up: breath * 0.2, lean: -0.24, headX: -0.05 + beat(t, 0.17) * 0.12, headY: 0.55 + beat(t, 0.13) * 0.5, raX: -2.5, reX: -0.25, laX: 0.3 + beat(t, 0.6) * 0.16, laZ: 0.75 + beat(t, 0.5) * 0.12, leX: -0.3, rlX: -1.0, rkX: 1.3, llX: -0.35, lkX: 0.75 }
    case 'slide': return { lean: 0.05, headX: 0.42, raX: -2.7 + beat(t, 6) * 0.05, laX: -2.55 - beat(t, 6) * 0.05, reX: -0.2, leX: -0.2, rlX: -0.75, llX: -0.95, rkX: 0.95, lkX: 1.15, squash: 0.03 }
    // By the fingers from an edge, back to us.
    case 'hang': { const kick = min(1, t * 2), s = beat(t, 0.95) * kick; return { roll: s * 0.09, raX: -3.02, laX: -3.02, raZ: 0.1, laZ: -0.1, headX: -0.35, headZ: -s * 0.12, rlX: s * 0.5, llX: -s * 0.5, rkX: 0.35 + max(0, -s) * 0.7, lkX: 0.35 + max(0, s) * 0.7, squash: 0.05 } }
    case 'pull': { const k = ease(t / 0.55); return { lean: 0.5 * sin(k * PI), headX: -0.3 + k * 0.3, raX: -3.02 + k * 2.75, laX: -3.02 + k * 2.75, reX: -1.5 * sin(k * PI), leX: -1.5 * sin(k * PI), raZ: -0.35 * k, laZ: 0.35 * k, rlX: -1.65 * sin(k * PI), rkX: 1.9 * sin(k * PI), llX: 0.2 * (1 - k), lkX: 0.5 * sin(k * PI) } }
    case 'look': { const turn = beat(t, 0.24); return { up: breath * 0.1, lean: 0.1, headX: 0.02, headY: turn * 0.75, twist: turn * 0.25, raX: -1.75, raZ: 0.42, reX: -1.55, laZ: 0.5, leX: -1.1, laX: 0.25, rlZ: -0.06, llZ: 0.06 } }
    case 'yawn': { const k = ease(t / 0.8) * ease((2.6 - t) / 0.7); return { up: k * 0.3, lean: -0.1 * k, headX: -0.5 * k, raX: -1.85 * k, raZ: 0.35 * k, reX: -1.75 * k, laZ: 1.9 * k, leX: -0.7 * k, squash: k * 0.04, roll: k * 0.05 } }
    case 'pushup': { const d = (1 - cos(t * 2 * PI * 0.8)) / 2; return { up: -5.6 - d * 2.6, pitch: 1.33 + d * 0.12, headX: -0.5, raX: -1.42 + d * 0.75, laX: -1.42 + d * 0.75, reX: -d * 1.5, leX: -d * 1.5, rlX: 0.05, llX: 0.05 } }
    case 'spin': { const h = sin(max(0, min(1, (t - 0.18) / 0.62)) * PI), low = t < 0.18 ? sin(t / 0.18 * PI) : t > 0.8 ? max(0, sin((t - 0.8) / 0.25 * PI)) : 0; return { up: h * 9 - low * 2.4, squash: h * 0.05 - low * 0.08, raX: -0.5 * h, laX: -0.5 * h, raZ: 0.35 * h, laZ: -0.35 * h, reX: -1.9 * h, leX: -1.9 * h, rlX: -low * 0.6, llX: -low * 0.6, rkX: low * 1.1 + h * 0.5, lkX: low * 1.1 + h * 0.5 } }
    // On the glass of the screen.
    case 'knock': { const w = t % 1.5, tap = w < 0.75 ? max(0, sin(w / 0.25 * PI * 2)) : 0; return { lean: 0.24, headX: -0.12, headZ: 0.12, raX: -1.75 - tap * 0.32, reX: -0.75 + tap * 0.6, raZ: 0.12, laX: -0.25, laZ: 0.15, leX: -0.5, rlX: -0.12, llX: 0.12 } }
    case 'clap': { const c = abs(beat(t, 1.9)); return { up: abs(beat(t, 1.9)) * 0.7, headX: -0.1, headZ: beat(t, 0.95) * 0.1, raX: -1.35, laX: -1.35, raZ: 0.62 - c * 0.5, laZ: -0.62 + c * 0.5, reX: -0.55, leX: -0.55 } }
    // Flat on the air, arms along the body: the wings do the rest.
    case 'fly': return { up: beat(t, 0.8) * 0.7, pitch: 1.12 + beat(t, 0.5) * 0.05, headX: -0.75, raX: 0.25, laX: 0.25, raZ: -0.3, laZ: 0.3, reX: -0.1, leX: -0.1, rlX: 0.06 + beat(t, 1.1) * 0.08, llX: 0.06 - beat(t, 1.1) * 0.08, rkX: 0.12, lkX: 0.12 }
    case 'throw': { const k = ease(t / 0.24), hit = ease((t - 0.26) / 0.12); return { lean: -0.16 * k + 0.4 * hit, twist: -0.5 * k + 0.9 * hit, raX: 0.9 * k - 3.1 * hit, raZ: -0.35, reX: -1.3 * k + 1.1 * hit, laX: -0.9 * k + 1.2 * hit, laZ: 0.2, rlX: 0.3 * k, llX: -0.4 * k, lkX: 0.3 } }
    case 'mine': { const w = (t % 0.62) / 0.62, up = w < 0.6 ? ease(w / 0.6) : 1 - ease((w - 0.6) / 0.22); return { lean: 0.34 - up * 0.22, twist: 0.25 - up * 0.35, headX: 0.25 - up * 0.2, raX: -0.75 - up * 1.75, reX: -0.25 - up * 0.5, raZ: 0.1, laX: -0.35, laZ: 0.12, leX: -0.5, rlX: 0.3, llX: -0.42, lkX: 0.45, rkX: 0.15, up: -0.7 } }
    case 'slash': { const w = (t % 0.8) / 0.8, side = Math.floor(t / 0.8) % 2 ? -1 : 1, k = ease(w / 0.35) - ease((w - 0.75) / 0.25), a = -1 + k * 2; return { up: -1.2 + abs(sin(w * PI)) * 0.8, lean: 0.2, twist: side * a * 0.6, headY: -side * a * 0.35, raX: -1.5 - (1 - k) * 0.7 * side, raY: side * a * 0.7, raZ: side * a * 0.5, reX: -0.35, laX: 0.35, laZ: 0.6, leX: -0.8, rlX: 0.35, llX: -0.6, lkX: 0.8, rkX: 0.2 } }
    case 'fish': { const pull = t % 6 > 5.2 ? sin((t % 6 - 5.2) / 0.8 * PI) : 0; return { ...pose('sit', t), lean: 0.02 - pull * 0.2, raX: -1.15 - pull * 0.6, raZ: 0.1, reX: -0.3, laX: -0.35, laZ: -0.15, leX: -0.7, headX: 0.22 - pull * 0.3 } }
    // Down on one knee, then up again, the totem held high.
    case 'revive': { const k = ease((t - 0.5) / 0.4); return { up: -4.5 * (1 - k) + abs(sin(max(0, t - 0.9) * 5)) * 1.4 * k, lean: 0.4 * (1 - k), headX: 0.5 - 0.75 * k, rlX: -1.3 * (1 - k), rkX: 1.6 * (1 - k), llX: 0.2 * (1 - k), lkX: 1.3 * (1 - k), raX: -0.4 - 2.5 * k, raZ: -0.1, reX: -0.2, laX: 0.2 * k, laZ: 0.15 + 0.6 * k } }
    case 'dance': { const s = beat(t, 1), d = beat(t, 2); return { up: abs(s) * 1.3 - 0.8, roll: s * 0.11, twist: s * 0.36, headZ: -s * 0.2, raX: -1.2 + d * 0.4, laX: -1.2 - d * 0.4, reX: -1.3 - d * 0.35, leX: -1.3 + d * 0.35, rlX: -max(0, s) * 0.5, rkX: max(0, s) * 0.9 + 0.12, llX: -max(0, -s) * 0.5, lkX: max(0, -s) * 0.9 + 0.12 } }
  }
}
/** How quickly the joints follow: fast for hits and steps, slow for settling down. */
export const pace = (a: Act) => ({ walk: 18, run: 22, write: 11, happy: 20, land: 26, crouch: 24, air: 14, fall: 15, held: 12, dance: 15, wave: 13, sleep: 3.4, sit: 6, think: 6, sad: 5, idle: 7, stretch: 9, climb: 20, cling: 7, slide: 14, hang: 13, pull: 24, look: 7, yawn: 8, pushup: 14, spin: 22, knock: 18, clap: 18, fly: 7, throw: 26, mine: 24, slash: 26, fish: 8, revive: 13 })[a]
