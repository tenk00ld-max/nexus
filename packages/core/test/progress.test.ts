import { describe, expect, it } from 'vitest'
import { dress, gains, ITEMS, levelOf, monthOf, okWears, progress, summary, xpFor, type Deed } from '../src/index.ts'

const deed = (at: Date, o: Partial<Deed> = {}): Deed => ({ at: +at, kind: 'sent', place: 'a', conversation: 'c', model: null, words: 10, tokens: 0, files: 0, steps: 0, ms: 0, spoken: false, ...o })
describe('levels and items', () => {
  it('reaches each level exactly where it says', () => { for (let l = 1; l < 60; l++) { expect(levelOf(xpFor(l))).toBe(l); if (l > 1) expect(levelOf(xpFor(l) - 1)).toBe(l - 1) } })
  it('says how far the next level is', () => { const p = progress(xpFor(8) + 10); expect(p).toMatchObject({ level: 8, left: xpFor(9) - xpFor(8) - 10 }); expect(p.next!.id).toBe('cape'); expect(progress(1e7).next).toBeNull() })
  it('names each item once', () => expect(new Set(ITEMS.map(i => i.id)).size).toBe(ITEMS.length))
  it('dresses in what is new or better, and respects an empty place', () => {
    expect(dress({}, gains(1, 12))).toMatchObject({ hand: 'torch', back: 'cape', feet: 'iron-feet', head: 'iron-head', chest: 'leather-chest' })
    expect(dress({ head: null, feet: 'diamond-feet' }, gains(9, 12))).toMatchObject({ head: null, feet: 'diamond-feet', back: 'elytra' })
  })
  it('refuses what does not go there', () => { expect(okWears({ hand: 'pearl', head: null })).toBe(true); expect(okWears({ hand: 'elytra' })).toBe(false); expect(okWears({ nose: 'pearl' })).toBe(false); expect(okWears(null)).toBe(false) })
})
describe('the month', () => {
  it('counts only its own days, and finds the habits', () => {
    const day = (n: number, h = 23) => new Date(2026, 11, n, h), all = [deed(new Date(2026, 10, 30, 12)), deed(day(1)), deed(day(2)), deed(day(3)), deed(day(3, 14), { place: 'b', spoken: true }), deed(day(3), { kind: 'answer', model: 'opus', files: 3, steps: 4, ms: 5000 }), deed(new Date(2027, 0, 1, 0))]
    const m = summary(all, '2026-12'); expect(m).toMatchObject({ days: 31, sent: 4, answers: 1, active: 3, streak: 3, bestDay: 3, bestHour: 23, files: 3, steps: 4, longest: 5000, spoken: 1, before: 1, placeCount: 2, kind: 'night' })
    expect(m.places[0]).toEqual({ id: 'a', sent: 3, share: 0.75 }); expect(m.models).toEqual([{ id: 'opus', answers: 1, share: 1 }]); expect(m.xp).toBe(4 * 5 + 10 + 15 + 4)
  })
  it('stands an empty month', () => expect(summary([], '2026-02')).toMatchObject({ days: 28, sent: 0, longest: 0, streak: 0, places: [], xp: 0 }))
  it('names a month by local time', () => expect(monthOf(+new Date(2026, 11, 31, 23, 59))).toBe('2026-12'))
})
