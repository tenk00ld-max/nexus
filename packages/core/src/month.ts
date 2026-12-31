import { gains, levelOf, worth, type Deed } from './progress.ts'

export const KINDS = ['night', 'early', 'marathon', 'builder', 'focus', 'explorer', 'talker'] as const
/** A month of work, in numbers. Nothing that was written is in here. */
export interface Month {
  /** "2026-12" */ month: string; days: number
  sent: number; answers: number; wordsSent: number; wordsRead: number; spoken: number; files: number; steps: number; tokens: number; /** Time Claude spent answering. */ ms: number; longest: number
  /** Messages sent on each day of the month. */ calendar: number[]; hours: number[]; active: number; streak: number; bestDay: number; bestHour: number
  places: { id: string; sent: number; share: number }[]; placeCount: number; conversations: number
  models: { id: string; answers: number; share: number }[]
  xp: number; from: number; to: number; gained: string[]; /** Messages sent the month before. */ before: number
  kind: (typeof KINDS)[number]
}
export const monthOf = (at: number) => { const d = new Date(at); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` }
const bounds = (m: string) => { const [y, n] = m.split('-').map(Number) as [number, number]; return [+new Date(y, n - 1, 1), +new Date(y, n, 1), new Date(y, n, 0).getDate(), +new Date(y, n - 2, 1)] as const }
const count = <T,>(list: T[], key: (x: T) => string) => { const m = new Map<string, number>(); for (const x of list) m.set(key(x), (m.get(key(x)) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1]) }
const top = (a: number[]) => a.indexOf(Math.max(...a))

/** `all`: everything ever done, so that levels are right. */
export function summary(all: Deed[], month: string): Month {
  const [start, end, days, before] = bounds(month), list = all.filter(d => d.at >= start && d.at < end), sent = list.filter(d => d.kind === 'sent'), answers = list.filter(d => d.kind === 'answer'), sum = (l: Deed[], k: 'words' | 'files' | 'steps' | 'tokens' | 'ms') => l.reduce((n, d) => n + d[k], 0)
  const calendar = Array<number>(days).fill(0), hours = Array<number>(24).fill(0); for (const d of sent) { const at = new Date(d.at); calendar[at.getDate() - 1]!++; hours[at.getHours()]!++ }
  let streak = 0, run = 0; for (const n of calendar) { run = n ? run + 1 : 0; streak = Math.max(streak, run) }
  const places = count(sent, d => d.place).map(([id, n]) => ({ id, sent: n, share: n / sent.length })), models = count(answers.filter(d => d.model), d => d.model!), told = models.reduce((n, m) => n + m[1], 0)
  const old = all.filter(d => d.at < start).reduce((n, d) => n + worth(d), 0), xp = list.reduce((n, d) => n + worth(d), 0), from = levelOf(old), to = levelOf(old + xp), active = calendar.filter(Boolean).length, files = sum(answers, 'files')
  const share = (from: number, to: number) => sent.filter(d => { const h = new Date(d.at).getHours(); return from < to ? h >= from && h < to : h >= from || h < to }).length / (sent.length || 1)
  const kind = share(22, 5) >= 0.35 ? 'night' : share(5, 9) >= 0.35 ? 'early' : active >= 20 || streak >= 10 ? 'marathon' : files >= 10 && files >= sent.length * 0.25 ? 'builder' : places.length > 1 && places[0]!.share >= 0.6 ? 'focus' : places.length >= 8 ? 'explorer' : 'talker'
  return {
    month, days, sent: sent.length, answers: answers.length, wordsSent: sum(sent, 'words'), wordsRead: sum(answers, 'words'), spoken: sent.filter(d => d.spoken).length, files, steps: sum(answers, 'steps'), tokens: sum(answers, 'tokens'), ms: sum(answers, 'ms'), longest: Math.max(0, ...answers.map(d => d.ms)),
    calendar, hours, active, streak, bestDay: top(calendar) + 1, bestHour: top(hours), places, placeCount: places.length, conversations: new Set(sent.map(d => d.conversation)).size, models: models.map(([id, n]) => ({ id, answers: n, share: n / told })),
    xp, from, to, gained: gains(from, to).map(i => i.id), before: all.filter(d => d.kind === 'sent' && d.at >= before && d.at < start).length, kind
  }
}
