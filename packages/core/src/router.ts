import { classify, type Classification, type TaskKind } from './tasks.ts'

export type ProviderId = 'claude-code' | 'ollama'
export type Priority = 'quality' | 'speed' | 'economy' | 'balanced'
export const PRIORITIES: Priority[] = ['balanced', 'quality', 'speed', 'economy']

export interface Model {
  /** Unique across providers: "provider/name". */
  id: string
  provider: ProviderId
  /** What the provider calls it. */
  ref: string
  name: string
  /** 1 to 5. */
  quality: number
  speed: number
  /** 0 is free (runs on this PC), 5 is the most expensive. */
  cost: number
  strengths: TaskKind[]
  vision: boolean
  local: boolean
  /** Never picked by the router: only by hand, or as the chosen fallback. */
  byHand?: boolean
  /** Claude models only: versions of one family are shown together, newest first. */
  family?: string; version?: string
}
export const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const
export type Effort = (typeof EFFORTS)[number]
/** How hard a model can be asked to think. Older ones refuse some levels, or all of them. */
export const effortsOf = (m: Model): readonly Effort[] => m.provider !== 'claude-code' || /haiku-4/.test(m.ref) ? [] : /-4-6$/.test(m.ref) ? EFFORTS.filter(e => e !== 'xhigh') : EFFORTS
/** The level asked for, or the nearest one below that this model knows. */
export const effortFor = (m: Model, wanted: Effort): Effort | undefined => effortsOf(m).findLast(e => EFFORTS.indexOf(e) <= EFFORTS.indexOf(wanted))
export interface RouteOptions {
  enabled: boolean
  priority: Priority
  blocked: string[]
  /** Model picked by hand. Wins over everything except a block. */
  manual?: string | null
  /** Used when the router is off, and tried next when an answer fails. */
  fallback?: string | null
  needsVision?: boolean
}
export type ReasonId = 'manual' | 'off' | 'task-strength' | 'fits-complexity' | 'light-enough' | 'priority' | 'local' | 'only-choice' | 'vision'
export interface Route { model: Model; how: 'auto' | 'manual' | 'off'; classification: Classification; reasons: ReasonId[]; ranking: { id: string; score: number }[] }

/** The newest of each family, then the older and dearer ones, which are only used when picked by hand. Ratings are NEXUS starting points that the person can edit. */
const FAMILIES = {
  opus: { quality: 5, speed: 2, cost: 5, strengths: ['code', 'analysis', 'math'] as TaskKind[] },
  sonnet: { quality: 4, speed: 3, cost: 3, strengths: ['code', 'writing', 'creative'] as TaskKind[] },
  haiku: { quality: 3, speed: 5, cost: 1, strengths: ['question', 'summary', 'translation'] as TaskKind[] },
  fable: { quality: 5, speed: 1, cost: 5, strengths: ['code', 'analysis', 'math'] as TaskKind[] }
}
type Family = keyof typeof FAMILIES
const claude = (family: Family, version: string, key?: string): Model => {
  const ref = `claude-${family}-${version.replace('.', '-')}`
  return { ...FAMILIES[family], id: `claude-code/${key ?? ref}`, provider: 'claude-code', ref, name: `Claude ${family[0]!.toUpperCase()}${family.slice(1)} ${version}`, vision: true, local: false, family, version, ...(key ? {} : { byHand: true }) }
}
export const CLAUDE_MODELS: Model[] = [
  claude('opus', '5.6', 'opus'), claude('sonnet', '5.6', 'sonnet'), claude('haiku', '5.5', 'haiku'),
  claude('fable', '5.2'), claude('opus', '5.5'), claude('opus', '5'), claude('opus', '4.8'), claude('opus', '4.6'),
  claude('sonnet', '5.5'), claude('sonnet', '5'), claude('sonnet', '4.6'), claude('haiku', '4.5')
]

/** A first guess from the size on disk and the name. */
export function modelFromOllama(m: { name: string; size?: number; capabilities?: string[] }): Model {
  const gb = (m.size ?? 4e9) / 1e9, n = m.name.toLowerCase()
  return {
    id: `ollama/${m.name}`, provider: 'ollama', ref: m.name, name: m.name, local: true, cost: 0,
    quality: gb < 3 ? 1 : gb < 12 ? 2 : gb < 35 ? 3 : 4, speed: gb < 3 ? 5 : gb < 12 ? 4 : gb < 35 ? 2 : 1,
    strengths: /cod(e|er)/.test(n) ? ['code'] : [],
    vision: m.capabilities ? m.capabilities.includes('vision') : /llava|vision|-vl|moondream|gemma3/.test(n)
  }
}

const WEIGHTS: Record<Priority, { fit: number; quality: number; speed: number; cost: number }> = {
  quality: { fit: 0.35, quality: 0.6, speed: 0.03, cost: 0.02 },
  balanced: { fit: 0.6, quality: 0.05, speed: 0.13, cost: 0.22 },
  speed: { fit: 0.3, quality: 0, speed: 0.6, cost: 0.1 },
  economy: { fit: 0.3, quality: 0, speed: 0.05, cost: 0.65 }
}

export const allowed = (models: Model[], blocked: string[]) => models.filter(m => !blocked.includes(m.id))

export function route(text: string, models: Model[], o: RouteOptions): Route | null {
  const classification = classify(text), free = allowed(models, o.blocked), byId = (id?: string | null) => free.find(m => m.id === id)
  const only = (model: Model, how: Route['how'], reasons: ReasonId[]): Route => ({ model, how, classification, reasons, ranking: [] })
  const manual = byId(o.manual)
  if (manual) return only(manual, 'manual', ['manual'])
  const pool = free.filter(m => (!m.byHand || m.id === o.fallback) && (!o.needsVision || m.vision))
  if (!pool.length) return null
  if (!o.enabled) return only(pool.find(m => m.id === o.fallback) ?? pool[0]!, 'off', ['off'])

  const need = 1 + 4 * classification.complexity, w = WEIGHTS[o.priority]
  const scored = pool.map(m => {
    const fit = m.quality >= need ? 5 : 5 - (need - m.quality) * 1.8
    const strong = m.strengths.includes(classification.task) ? 0.35 : 0
    return { m, score: w.fit * fit + w.quality * m.quality + w.speed * m.speed + w.cost * (5 - m.cost) + strong }
  }).sort((a, b) => b.score - a.score)
  const { m } = scored[0]!
  const reasons: ReasonId[] = []
  if (scored.length === 1) reasons.push('only-choice')
  if (o.needsVision) reasons.push('vision')
  if (m.strengths.includes(classification.task)) reasons.push('task-strength')
  reasons.push(classification.complexity < 0.35 && m.quality <= 3 ? 'light-enough' : 'fits-complexity')
  if (o.priority !== 'balanced') reasons.push('priority')
  if (m.local) reasons.push('local')
  return { model: m, how: 'auto', classification, reasons, ranking: scored.map(s => ({ id: s.m.id, score: Math.round(s.score * 100) / 100 })) }
}
