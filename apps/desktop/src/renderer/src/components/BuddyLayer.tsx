import { loadSkin, mountBuddy, type Buddy } from '@nexus/buddy'
import { useEffect, useRef } from 'react'
import { useT } from '../i18n.ts'
import { fail, useNexus } from '../store.ts'

/** It stands on the writing box when there is one, otherwise at the bottom of the window. */
const perches = () => [...document.querySelectorAll('[data-perch]')].map(e => e.getBoundingClientRect()).map(r => ({ left: r.left, right: r.right, y: r.top - 2 }))
export function BuddyLayer() {
  const t = useT(), ref = useRef<Buddy | null>(null), mood = useNexus(s => s.mood), { buddy: b, theme } = useNexus(s => s.settings)
  useEffect(() => { ref.current = mountBuddy({ perches, floor: false, height: b.height, accent: theme.colors.accent, calm: !theme.animations, sleepAfter: b.sleepAfter, label: t('buddy') }); if (!ref.current) fail(new Error('no-3d')); return () => { ref.current?.destroy(); ref.current = null } }, []) // eslint-disable-line
  useEffect(() => { ref.current?.set({ height: b.height, accent: theme.colors.accent, calm: !theme.animations, sleepAfter: b.sleepAfter, label: t('buddy') }) }, [b.height, b.sleepAfter, theme.colors.accent, theme.animations]) // eslint-disable-line
  useEffect(() => { let on = true; if (b.skin) loadSkin(b.skin).then(skin => { if (on) ref.current?.set({ skin }) }, fail); else ref.current?.set({ skin: null }); return () => { on = false } }, [b.skin])
  useEffect(() => { ref.current?.mood(mood); if (mood !== 'happy' && mood !== 'sad') return; const id = setTimeout(() => useNexus.setState(s => s.mood === mood ? { mood: 'free' } : {}), 3000); return () => clearTimeout(id) }, [mood])
  return null
}
