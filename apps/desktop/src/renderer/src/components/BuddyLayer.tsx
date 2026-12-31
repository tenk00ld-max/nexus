import { loadSkin, mountBuddy, type Buddy, type Moment, type Perch, type Wall } from '@nexus/buddy'
import { useEffect, useRef } from 'react'
import { lineFor } from '../buddy-lines.ts'
import { useT } from '../i18n.ts'
import { fail, useNexus } from '../store.ts'

import { buddyRef, dropped } from '../secret.ts'

/** Really on screen, and not under something else? Asked a few times a second, not at every picture. */
const seen = new WeakMap<Element, { at: number; ok: boolean }>()
const visible = (e: Element, r: DOMRect) => {
  const now = performance.now(), was = seen.get(e); if (was && now - was.at < 220) return was.ok
  const ok = !e.closest('[inert]') && [0.2, 0.5, 0.8].some(k => { const top = document.elementFromPoint(r.left + r.width * k, r.top + 4); return !!top && (e.contains(top) || top.contains(e)) })
  seen.set(e, { at: now, ok }); return ok
}
/** Every box it can stand on, best first. A box with others right on top of it only offers what is left free between them. */
function perches(): Perch[] {
  const all = [...document.querySelectorAll<HTMLElement>('[data-perch]')].map(e => ({ e, r: e.getBoundingClientRect(), n: Number(e.dataset.perch) })).filter(x => x.r.width > 40 && x.r.top > 0 && x.r.top < innerHeight && visible(x.e, x.r)).sort((a, b) => a.n - b.n)
  return all.flatMap(({ e, r }) => {
    const round = Math.min(r.height / 2, parseFloat(getComputedStyle(e).borderTopLeftRadius) || 0) * 0.5
    let free: [number, number][] = [[r.left + round, r.right - round]]
    for (const { e: o, r: q } of all) if (o !== e && q.bottom <= r.top + 3 && q.bottom > r.top - 16) free = free.flatMap(([a, b]): [number, number][] => q.right <= a || q.left >= b ? [[a, b]] : [[a, q.left], [q.right, b]])
    return free.map(([left, right]) => ({ left, right, y: r.top + 1, bottom: r.bottom, key: e }))
  })
}
/** The edges of the side panes, and of the window where there is none. */
function walls(): Wall[] {
  const out: Wall[] = [], panes = [...document.querySelectorAll<HTMLElement>('[data-wall]:not([inert])')].map(e => ({ e, r: e.getBoundingClientRect() })), left = panes.find(p => p.r.left < innerWidth / 3), right = panes.find(p => p.r.right > innerWidth * 2 / 3)
  out.push({ x: left ? left.r.right : 0, side: -1, top: 0, bottom: innerHeight, key: left?.e ?? 'left' }, { x: right ? right.r.left : innerWidth, side: 1, top: 0, bottom: innerHeight, key: right?.e ?? 'right' }); return out
}
const word = (m: Moment) => { const { buddy, language, person } = useNexus.getState().settings; return buddy.talks ? lineFor(m, language, person.name) : null }
export function BuddyLayer() {
  const t = useT(), ref = useRef<Buddy | null>(null), mood = useNexus(s => s.mood), { buddy: b, theme } = useNexus(s => s.settings)
  useEffect(() => { ref.current = buddyRef.current = mountBuddy({ perches, walls, talk: word, dropped, wears: b.wears, floor: false, height: b.height, accent: theme.colors.accent, calm: !theme.animations, sleepAfter: b.sleepAfter, label: t('buddy') }); if (!ref.current) fail(new Error('no-3d')); return () => { ref.current?.destroy(); ref.current = buddyRef.current = null } }, []) // eslint-disable-line
  useEffect(() => { ref.current?.set({ height: b.height, accent: theme.colors.accent, calm: !theme.animations, sleepAfter: b.sleepAfter, label: t('buddy') }) }, [b.height, b.sleepAfter, theme.colors.accent, theme.animations]) // eslint-disable-line
  useEffect(() => { ref.current?.set({ wears: b.wears }) }, [b.wears])
  useEffect(() => { let on = true; if (b.skin) loadSkin(b.skin).then(skin => { if (on) ref.current?.set({ skin }) }, fail); else ref.current?.set({ skin: null }); return () => { on = false } }, [b.skin])
  useEffect(() => { ref.current?.mood(mood); if (mood !== 'happy' && mood !== 'sad') return; const id = setTimeout(() => useNexus.setState(s => s.mood === mood ? { mood: 'free' } : {}), 3000); return () => clearTimeout(id) }, [mood])
  return null
}
