/** Paranoia's ghost and its violet orb, as on the Crystal SMP site: it opens its eyes, the orb circles it, then dives into an eye and the camera follows. */
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), soft = (x: number) => x * x * (3 - 2 * x), between = (t: number, a: number, b: number) => clamp((t - a) / (b - a))
const spring = (p: number) => p <= 0 ? 0 : p >= 1 ? 1 : 1 - Math.exp(-6 * p) * Math.cos(p * 11)
const SVG = '<svg xmlns="http://www.w3.org/2000/svg"><defs><radialGradient id="pg1"><stop offset="0" stop-color="#8f3dff" stop-opacity=".95"/><stop offset=".45" stop-color="#6a1fe0" stop-opacity=".55"/><stop offset="1" stop-color="#5a14c8" stop-opacity="0"/></radialGradient></defs><g class="aura"><circle cx="36" cy="34" r="60" fill="url(#pg1)"/></g><g class="corps"><path fill="#fff" d="M36 1C19 1 13 17 11 31 9 45 5 52 1 59q-2 5 5 4 6-1 9 2 5 4 11 0 4-3 10 1 6-4 10-1 6 4 11 0 3-3 9-2 7 1 5-4c-4-7-8-14-10-28C59 17 53 1 36 1Z"/><g fill="#08060f"><g class="yeux"><ellipse cx="29" cy="28" rx="4.5" ry="9"/><ellipse cx="45" cy="28" rx="4.5" ry="9"/></g></g></g><circle class="rond" r="0" fill="#a34dff"/></svg>'
const ORBIT = 1.6, DIVE = 5.4
/** When the orb reaches the eye. */
export const IN = 6.9
export const LASTS = IN + 1.3

export function ghost(host: HTMLElement) {
  host.innerHTML = SVG
  const $ = <T extends Element>(s: string) => host.querySelector(s) as T
  const svg = $<SVGSVGElement>('svg'), body = $('.corps'), eyes = $('.yeux'), both = [...host.querySelectorAll('ellipse')], aura = $('.aura'), orb = $('.rond')
  let front = true
  return (v: number) => {
    const ap = spring(between(v, 0, 1.3)), blink = (a: number) => 1 - Math.sin(between(v, a, a + 0.22) * Math.PI) * 0.97, open = soft(between(v, 0.9, 1.2)) * blink(1.55) * blink(3.4)
    const u = clamp(v - DIVE, 0, IN - DIVE), an = -Math.PI / 2 + Math.PI * 4.5 * between(v, ORBIT, DIVE) ** 1.5 + Math.PI * 1.776 * (u - u * u / (2 * (IN - DIVE))), m = soft(between(v, DIVE, IN)), s = Math.sin(an), ox = 36 + Math.cos(an) * 47, oy = 37 + s * 13 - Math.cos(an) * 5
    const watching = soft(between(v, ORBIT, ORBIT + 0.5)) * (1 - m), r = [ox + (29 - ox) * m, oy + (28 - oy) * m, (6 + s * 1.4) * (1 - m) + 2.6 * m], ahead = v > DIVE || s > 0
    r[2]! *= v < ORBIT ? 0 : 1 - soft(between(v, IN - 0.1, IN + 0.85))
    const follow = soft(between(v, DIVE - 0.5, IN + 0.1)), zoom = soft(between(v, DIVE + 0.1, IN + 1)), ratio = innerWidth / innerHeight, h = (ratio < 1 ? 118 / ratio : 128) * Math.pow(0.012, zoom), w = h * ratio
    const cx = 36 + (r[0]! - 36) * follow, cy = 34 + (r[1]! - 34) * follow; svg.setAttribute('viewBox', `${cx - w / 2} ${cy - h / 2} ${w} ${h}`)
    const life = 1 - follow, sq = Math.sin(v * 2.1) * 0.018 * life
    body.setAttribute('transform', `translate(36 ${34 + Math.sin(v * 1.7) * 1.3 * life}) scale(${ap * (1 + sq)} ${ap * (1 - sq)}) rotate(${Math.sin(v * 1.2) * 1.6 * life}) translate(-36 -34)`)
    eyes.setAttribute('transform', `translate(${Math.cos(an) * 5 * watching} ${s * 2.2 * watching})`); both.forEach(e => e.setAttribute('ry', String(Math.max(0.35, 9 * open))))
    aura.setAttribute('opacity', String(ap * (1 - zoom) * (0.88 + Math.sin(v * 2.4) * 0.12)))
    if (ahead !== front) { front = ahead; if (ahead) svg.append(orb); else body.before(orb) }
    orb.setAttribute('cx', String(r[0])); orb.setAttribute('cy', String(r[1])); orb.setAttribute('r', String(r[2]))
  }
}
