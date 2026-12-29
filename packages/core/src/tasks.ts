import { words } from './language.ts'

export const TASKS = ['code', 'writing', 'analysis', 'translation', 'summary', 'creative', 'math', 'question', 'general'] as const
export type TaskKind = (typeof TASKS)[number]
export interface Classification { task: TaskKind; /** 0 (trivial) to 1 (demanding) */ complexity: number; signals: string[] }

// Order matters only for ties: the first kind listed wins.
const RULES: [TaskKind, number, RegExp][] = [
  ['translation', 4, words('tradui\\p{L}*|translat\\p{L}*', 'giu')],
  ['summary', 4, words('résum\\p{L}*|synthétis\\p{L}*|synthèse|summar\\p{L}*|tl;?dr|condense', 'giu')],
  ['code', 2, words('code|coder|fonction|function|script|bug|debug|déboguer?|refactor\\p{L}*|api|regex|sql|typescript|javascript|python|rust|java|react|css|html|docker|compil\\p{L}*|class|classe|algorithm\\p{L}*|algorithme|endpoint|backend|frontend|implement|implémente\\p{L}*|c\\+\\+|unit tests?', 'giu')],
  ['math', 2, words('calcul\\p{L}*|équation|equation|intégrale|integral|dérivée|derivative|théorème|theorem|probabilit\\p{L}*|matrice|matrix|solve|résou\\p{L}*', 'giu')],
  ['creative', 2, words('histoire|story|poème|poem|chanson|song|roman|novel|personnage|character|scénario|imagine|slogan|haiku|conte|fiction|lyrics', 'giu')],
  ['analysis', 2, words('analys\\p{L}*|analyz\\p{L}*|compar\\p{L}*|évalu\\p{L}*|evaluat\\p{L}*|stratégi\\p{L}*|strateg\\p{L}*|risques?|risks?|architecture|trade-?offs?|diagnos\\p{L}*|audit|prouve\\p{L}*|prove', 'giu')],
  ['writing', 2, words('rédige\\p{L}*|rédaction|mail|email|e-mail|lettre|letter|article|essay|blog|discours|speech|cv|resume|cover letter|post|page', 'giu')],
  ['writing', 1, words('écris|écrire|write|draft', 'giu')]
]
const DEMANDING = words('architecture|distribu\\p{L}*|concurren\\p{L}*|optimis\\p{L}*|optimiz\\p{L}*|sécurité|security|prove|prouve\\p{L}*|démontre\\p{L}*|complex\\p{L}*|en détail|in depth|détaillée?|detailed|critical|critique|migration|entire|complet|complète|complete|strateg\\p{L}*|stratégi\\p{L}*|step by step|étape par étape|design|conçois|concevoir|implement|implémente\\p{L}*|compare|tests?', 'giu')
const SEQUENCE = words('puis|ensuite|enfin|then|finally|after that|and then|également|also', 'giu')
const QUESTION = /^(what|who|when|where|which|why|how|is|are|does|do|can|quel|quelle|quels|quelles|qui|quand|où|pourquoi|comment|combien|est-ce|c['’]est quoi)(?![\p{L}])|\?\s*$/iu

export function classify(text: string): Classification {
  const t = text.slice(0, 20000), score = new Map<TaskKind, number>(), signals: string[] = []
  for (const [task, weight, re] of RULES) {
    const hits = [...new Set((t.match(re) ?? []).map(h => h.toLowerCase()))]
    if (hits.length) { score.set(task, (score.get(task) ?? 0) + weight * hits.length); signals.push(...hits.slice(0, 3)) }
  }
  if (/```|=>|\bconst \w|\bdef \w+\(|;\s*$/m.test(t)) { score.set('code', (score.get('code') ?? 0) + 3); signals.push('code block') }
  let task: TaskKind = 'general', best = 0
  for (const [k, v] of score) if (v > best) { best = v; task = k }
  if (!best && QUESTION.test(t.trim())) task = 'question'

  const count = t.split(/\s+/).filter(Boolean).length
  const hard = new Set((t.match(DEMANDING) ?? []).map(h => h.toLowerCase())).size
  const steps = (t.match(SEQUENCE)?.length ?? 0) + (t.match(/^\s*(?:[-*•]|\d+[.)])\s/gm)?.length ?? 0)
  const base = { question: 0.05, translation: 0.15, summary: 0.2, general: 0.15, writing: 0.25, creative: 0.3, math: 0.4, code: 0.35, analysis: 0.4 }[task]
  const complexity = Math.min(1, base + Math.min(0.25, count / 800) + Math.min(0.4, hard * 0.1) + Math.min(0.15, steps * 0.04))
  return { task, complexity: Math.round(complexity * 100) / 100, signals: [...new Set(signals)].slice(0, 6) }
}
