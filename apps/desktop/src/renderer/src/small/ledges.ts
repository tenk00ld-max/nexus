import type { Perch } from '@nexus/buddy'
import type { Pane } from '../../../shared/small.ts'

/** The part of each window's top edge that nothing covers, front window first, then the bottom of the screen. */
export function ledges(panes: Pane[], width: number, height: number, tall: number): Perch[] {
  const out: Perch[] = []
  panes.forEach((p, i) => {
    if (p.top < tall || p.top > height - tall * 0.6) return // no room above it, or hardly off the ground
    let free: [number, number][] = [[Math.max(0, p.left), Math.min(width, p.right)]]
    for (const q of panes.slice(0, i)) if (q.top < p.top && q.bottom > p.top - tall * 0.5) free = free.flatMap(([a, b]): [number, number][] => q.right <= a || q.left >= b ? [[a, b]] : [[a, q.left], [q.right, b]])
    for (const [left, right] of free) if (right - left > 70) out.push({ left: left + 8, right: right - 8, y: p.top + 1, bottom: p.bottom, key: p.id })
  })
  return [...out, { left: 20, right: width - 20, y: height - 2, key: 'ground' }]
}
