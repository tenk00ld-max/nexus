/** What the buddy and the hidden scene share. */
import type { BlackHole } from '@nexus/blackhole'
import type { Buddy } from '@nexus/buddy'
import { useNexus } from './store.ts'

export const buddyRef: { current: Buddy | null } = { current: null }
/** The hole of the home page, when it is on screen. */
export const holeRef: { current: BlackHole | null } = { current: null }

/** The black hole on screen, or else the middle of the window. */
export function holeAt(): { x: number; y: number; reach: number; there: boolean } {
  const r = [...document.querySelectorAll('[data-hole]')].map(e => e.getBoundingClientRect()).find(r => r.width > 100 && r.height > 100)
  return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2, reach: Math.min(r.width, r.height) * 0.17, there: true } : { x: innerWidth / 2, y: innerHeight / 2, reach: 0, there: false }
}

const warning = { fr: 'Fais pas des choses comme ça, mon ami a le Konami code.', en: 'Don’t do things like that, my friend has the Konami code.' }

/** The buddy was let go of over the hole: it is taken, then given back, not happy about it. */
export function dropped(x: number, y: number) {
  const h = holeAt(), b = buddyRef.current; if (!b || !h.there || Math.hypot(x - h.x, y - h.y) > h.reach) return false
  b.swallow(h.x, h.y)
  setTimeout(() => b.eject(h.x, h.y, (Math.random() < 0.5 ? -1 : 1) * 520, -620), 2600)
  setTimeout(() => b.say(warning[useNexus.getState().settings.language], 5.5), 4100)
  return true
}
