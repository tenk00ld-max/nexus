import { detectLanguage, words, type Lang } from './language.ts'
import { classify, type TaskKind } from './tasks.ts'

export type Mode = 'short' | 'balanced' | 'detailed'
export const MODES: Mode[] = ['short', 'balanced', 'detailed']
/** `rules` only rewrites. `templates` also adds constraints that suit the task. */
export type Engine = 'rules' | 'templates'
export type ChangeId = 'filler' | 'duplicate' | 'sections' | 'constraints'
export type AmbiguityId = 'vague' | 'length-conflict' | 'no-audience' | 'too-short' | 'unclear-reference'
export interface Optimized {
  text: string; original: string; language: Lang; task: TaskKind
  changes: { id: ChangeId; count: number }[]
  ambiguities: { id: AmbiguityId; excerpt?: string }[]
  tokensBefore: number; tokensAfter: number
}

/** Rough count, good enough to compare two prompts. */
export const estimateTokens = (t: string) => Math.ceil(t.length / 4)

// Code, links and quotes are swapped for private-use marks so that no rule can touch them.
const KEEP = /(```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$))|`[^`\n]+`|https?:\/\/[^\s<>"'»”)]*[^\s<>"'»”).,;:!?]|"[^"\n]{1,2000}"|«[^»\n]{1,2000}»|“[^”\n]{1,2000}”/g
const MARK = /\uE000(\d+)\uE001/g
function protect(text: string) {
  const kept: string[] = [], index = new Map<string, number>()
  const out = text.replace(KEEP, (m, fence?: string) => {
    let i = index.get(m); if (i === undefined) { i = kept.push(m) - 1; index.set(m, i) }
    const mark = `\uE000${i}\uE001`; return fence ? `\n${mark}\n` : mark
  })
  const isBlock = (u: string) => { const m = /^\uE000(\d+)\uE001$/.exec(u.trim()); return !!m && /^(```|~~~)/.test(kept[Number(m[1])]!) }
  return { out, isBlock, restore: (t: string) => t.replace(MARK, (_, i) => kept[Number(i)]!) }
}

const GREETING = /^(?:(?:hello|hi|hey|dear|good (?:morning|evening|afternoon)|bonjour|bonsoir|salut|coucou)(?: (?:claude|chatgpt|there|everyone|à tous))?|(?:thanks?(?: you)?|many thanks|merci)(?: (?:in advance|a lot|so much|very much|d['’]avance|beaucoup|bien))*|cordialement|best regards|please)\s*[,.!…]*$/iu
const LEADING_GREETING = /^(?:hello|hi|hey|bonjour|bonsoir|salut|coucou)(?: (?:claude|chatgpt|there))?\s*[,!.]\s+/iu
const REQUEST: RegExp[] = [
  /^(?:please\s+)?(?:could|can|would|will) you (?:please |kindly |maybe )*(?:help me (?:to )?)?(?=\p{L})/iu,
  /^i(?:['’]d| would) (?:like|love|want) (?:for )?you to (?:please )?/iu, /^i (?:want|need) you to (?:please )?/iu,
  /^(?:est[- ]ce que )?(?:tu (?:peux|pourrais)|vous (?:pouvez|pourriez))(?: (?:bien|peut-être))? (?:me |m['’])?(?=\p{L}+(?:er|ir|re|oir)(?!\p{L}))/iu,
  /^(?:(?:peux|pourrais)[- ]tu|(?:pouvez|pourriez)[- ]vous)(?: (?:bien|peut-être))? (?:me |m['’])?(?=\p{L}+(?:er|ir|re|oir)(?!\p{L}))/iu
]
// "je veux que tu fasses" needs another verb form. Only forms that are certain are changed.
const SUBJUNCTIVE: Record<string, string> = { fasses: 'fais', crées: 'crée', écrives: 'écris', expliques: 'explique', donnes: 'donne', trouves: 'trouve', corriges: 'corrige', analyses: 'analyse', compares: 'compare', traduises: 'traduis', résumes: 'résume', rédiges: 'rédige', proposes: 'propose', génères: 'génère', développes: 'développe' }
const WISH = /^je (?:veux|voudrais|souhaite|souhaiterais|aimerais) que tu (?:me )?(\p{L}+)/iu
const POLITE = words("s['’]il (?:te|vous) pla[iî]t|stp|svp|please|if you don['’]t mind", 'giu')
const FILLER = words("en fait|du coup|basically|you know|i mean|tu vois|si possible bien sûr", 'giu')
const DOUBLED = /(?<!\p{L})(\p{L}{3,}) \1(?!\p{L})/giu
const DOUBLES_OK = /^(nous|vous|that|had|bye|cha|haha)$/i

const capital = (s: string) => s.replace(/^(\p{Ll})/u, c => c.toUpperCase())
const tidy = (s: string) => s.replace(/[ \t]{2,}/g, ' ').replace(/^[\s,;]+/, '').replace(/,\s*,+/g, ',').replace(/ +([,.])/g, '$1').replace(/,\s*([.!?])/g, '$1').trim()

// Chat French, spelled out. Only forms that have a single meaning.
const CHAT: [RegExp, string][] = ([['jsp', 'je ne sais pas'], ['(?:pk|pq|prq|prkoi)', 'pourquoi'], ['(?:pcq|pck|psk)', 'parce que'], ['(?:qqch|qqc)', 'quelque chose'], ['qqn', 'quelqu’un'], ['(?:bcp|bcq)', 'beaucoup'], ['(?:mtn|mnt)', 'maintenant'], ['tjrs?', 'toujours'], ['(?:vrm|vrmt)', 'vraiment'], ['dsl', 'désolé'], ['jveux', 'je veux'], ['jpeux', 'je peux'], ['chuis', 'je suis'], ['quil', 'qu’il'], ['ducoup', 'du coup'], ['sava', 'ça va'], ['c quoi', 'c’est quoi'], ['c(?= (?:pas|pour|un|une|le|la|trop|bien|juste|mon|ma|moche))', 'c’est'], ['cv', 'ça va']] as const).map(([a, b]) => [words(a, 'giu'), b])

/** Cleans one sentence. Returns '' when nothing but politeness was in it. */
function clean(unit: string, fr: boolean): { text: string; hits: number } {
  if (GREETING.test(unit)) return { text: '', hits: 1 }
  let hits = 0, request = false
  const cut = (s: string, re: RegExp, to = '') => s.replace(re, m => { hits++; return m.startsWith(' ') ? ' ' : to })
  let t = unit; if (fr) for (const [re, to] of CHAT) t = t.replace(re, () => { hits++; return to })
  t = cut(t, LEADING_GREETING); t = cut(t, POLITE); t = tidy(cut(t, FILLER))
  for (const re of REQUEST) if (re.test(t)) { t = t.replace(re, ''); hits++; request = true; break }
  t = t.replace(WISH, (m, v: string) => { const to = SUBJUNCTIVE[v.toLowerCase()]; if (!to) return m; hits++; return to })
  t = t.replace(DOUBLED, (m, w: string) => { if (DOUBLES_OK.test(w)) return m; hits++; return w })
  if (!hits) return { text: unit.trim(), hits }
  t = tidy(t); if (request) t = t.replace(/\s*\?$/, '.')
  return { text: /[\p{L}\p{N}\uE000]/u.test(t) ? capital(t) : '', hits }
}

const SMALL = new Set(['le', 'la', 'les', 'un', 'une', 'des', 'du', 'de', 'the', 'a', 'an', 'of'])
/** Two sentences are the same only if their meaningful words are the same, in the same order. */
const keyOf = (s: string) => (s.toLowerCase().match(/\uE000\d+\uE001|[\p{L}\p{N}]+/gu) ?? []).filter(w => !SMALL.has(w)).join(' ')

const ABBREVIATION = /(?:^|[\s(])(?:M|Mme|Mlle|Mr|Mrs|Ms|Dr|St|vs|cf|ex|e\.g|i\.e|p|art|fig|no)\.$/
function sentences(text: string): string[] {
  const out: string[] = []
  for (const line of text.split(/\n+/)) for (const s of line.split(/(?<=[.!?…])\s+(?=[\p{Lu}\p{N}\uE000¿¡])/u)) {
    if (!s.trim()) continue
    const last = out.at(-1); if (last && ABBREVIATION.test(last)) out[out.length - 1] = `${last} ${s.trim()}`; else out.push(s.trim())
  }
  return out
}

type Section = 'goal' | 'context' | 'constraints' | 'format'
const ORDER: Section[] = ['goal', 'context', 'constraints', 'format']
const TITLES: Record<Lang, Record<Section, string>> = {
  fr: { goal: 'Objectif', context: 'Contexte', constraints: 'Contraintes', format: 'Format attendu' },
  en: { goal: 'Goal', context: 'Context', constraints: 'Constraints', format: 'Expected format' }
}
const FORMAT = /^(?:présente|présenter|réponds|répondre|answer|reply|respond|return|format|formate|output|show|present|donne|give|utilise|use)(?!\p{L}).*(?<!\p{L})(?:tableau|table|listes?|lists?|json|csv|yaml|markdown|bullets?|puces|paragraph(?:e|es|s)?|slides?|format)(?!\p{L})/iu
const CONSTRAINT_START = /^(?:ne |n['’]|do not|don['’]t|never|jamais|évite|avoid|only|uniquement|seulement|keep|garde|use |utilise|sans |without|no |pas de|aucun|maximum|max |minimum|must )/iu
const CONSTRAINT = words("doit|doivent|devra|devront|must|should|shall|have to|has to|il faut|il ne faut pas|interdit|obligatoire|at most|no more than|au maximum|au plus|cannot|can['’]t")
const CONTEXT = /^(?:je suis|je travaille|nous sommes|on est|j['’]ai|nous avons|mon |ma |mes |notre |nos |actuellement|aujourd['’]hui|c['’]est pour|il s['’]agit|i am|i['’]m|i run|i work|i have|i own|we are|we['’]re|we have|my |our |currently|this is for|it['’]s for)/iu
const sectionOf = (u: string): Section =>
  FORMAT.test(u) ? 'format' : CONSTRAINT_START.test(u) || CONSTRAINT.test(u) ? 'constraints' : CONTEXT.test(u) ? 'context' : 'goal'

/** Constraints worth adding, each skipped when the prompt already covers it. */
const ADD: Record<TaskKind, { skip: RegExp; fr: string; en: string }[]> = {
  code: [
    { skip: words('erreurs?|errors?|edge|limites?', 'iu'), fr: 'Traite les erreurs et les cas limites.', en: 'Handle errors and edge cases.' },
    { skip: words('complet|complete|runnable|exécutable', 'iu'), fr: 'Donne un code complet, prêt à être lancé.', en: 'Give complete code that runs as is.' },
    { skip: words('tests?|exemples?|examples?', 'iu'), fr: 'Montre un exemple d’utilisation.', en: 'Show one usage example.' },
    { skip: words('expli\\p{L}*|expla\\p{L}*', 'iu'), fr: 'Explique brièvement les choix importants.', en: 'Briefly explain the choices that matter.' }],
  writing: [
    { skip: words('ton|tone|style', 'iu'), fr: 'Écris de façon claire et naturelle, sans formules toutes faites.', en: 'Write clearly and naturally, without stock phrases.' },
    { skip: words('mots|words|court|short|long|longueur|length', 'iu'), fr: 'Chaque phrase doit apporter quelque chose.', en: 'Make every sentence earn its place.' },
    { skip: words('titres?|titles?|paragraph\\p{L}*', 'iu'), fr: 'Mets l’idée principale au début.', en: 'Put the main point first.' }],
  analysis: [
    { skip: words('hypothèses?|assumptions?', 'iu'), fr: 'Sépare les faits des hypothèses.', en: 'Separate facts from assumptions.' },
    { skip: words('recommand\\p{L}*|recommend\\p{L}*|conclu\\p{L}*', 'iu'), fr: 'Termine par une recommandation claire et sa raison.', en: 'End with one clear recommendation and its reason.' },
    { skip: words('risques?|risks?|limites?|limits?', 'iu'), fr: 'Signale les risques et ce qui reste incertain.', en: 'Point out the risks and what stays uncertain.' }],
  translation: [
    { skip: words('ton|tone|registre|register', 'iu'), fr: 'Garde le ton et le sens de l’original.', en: 'Keep the tone and meaning of the original.' },
    { skip: words('noms? propres?|proper names?', 'iu'), fr: 'Ne traduis pas les noms propres ni le code.', en: 'Do not translate proper names or code.' }],
  summary: [
    { skip: words('chiffres?|figures?|numbers?', 'iu'), fr: 'Garde les chiffres et les noms importants.', en: 'Keep the important figures and names.' },
    { skip: words('ajoute\\p{L}*|add', 'iu'), fr: 'N’ajoute rien qui ne soit pas dans la source.', en: 'Add nothing that is not in the source.' }],
  creative: [
    { skip: words('clichés?', 'iu'), fr: 'Évite les clichés et surprends.', en: 'Avoid clichés and be surprising.' },
    { skip: words('détails?|details?|images?', 'iu'), fr: 'Préfère les détails concrets aux généralités.', en: 'Prefer concrete details to generalities.' }],
  math: [
    { skip: words('étapes?|steps?', 'iu'), fr: 'Montre les étapes du raisonnement.', en: 'Show the steps of the reasoning.' },
    { skip: words('vérifi\\p{L}*|check|verify', 'iu'), fr: 'Vérifie le résultat à la fin.', en: 'Check the result at the end.' }],
  question: [
    { skip: words('direct\\p{L}*', 'iu'), fr: 'Donne la réponse d’abord, puis l’explication.', en: 'Give the answer first, then the explanation.' },
    { skip: words('sûr|sure|certain', 'iu'), fr: 'Dis clairement ce dont tu n’es pas sûr.', en: 'Say plainly what you are not sure about.' }],
  general: [
    { skip: words('concret|concrete|précis|specific', 'iu'), fr: 'Sois concret et précis.', en: 'Be concrete and specific.' },
    { skip: words('exemples?|examples?', 'iu'), fr: 'Donne un exemple quand cela aide.', en: 'Give an example where it helps.' }]
}
const ASK = { skip: words('demande-moi|pose-moi|ask me', 'iu'), fr: 'S’il manque une information essentielle, demande-la-moi avant de répondre.', en: 'If something essential is missing, ask me before you answer.' }

const VAGUE = words('better|nice|good|cool|modern|something|stuff|things?|etc|some|quickly|mieux|bien|beau|belle|joli\\p{L}*|moderne|trucs?|choses?|quelque chose|quelques|rapidement|sympa', 'giu')
const SHORT_WISH = words('short|brief|concise|court|courte|bref|brève|concis\\p{L}*', 'iu')
const LONG_WISH = words('detailed|exhaustive|in depth|long|détaillée?s?|exhaustif|exhaustive|approfondie?|en détail', 'iu')
const AUDIENCE = words('pour (?:des|les|un|une|mon|ma|mes)|audience|public|readers?|lecteurs?|clients?|customers?|for (?:my|a|an|the)|à (?:mon|ma|mes)|to my', 'iu')

function ambiguities(text: string, task: TaskKind): Optimized['ambiguities'] {
  const out: Optimized['ambiguities'] = []
  for (const w of [...new Set((text.match(VAGUE) ?? []).map(x => x.toLowerCase()))].slice(0, 3)) out.push({ id: 'vague', excerpt: w })
  const s = SHORT_WISH.exec(text), l = LONG_WISH.exec(text); if (s && l) out.push({ id: 'length-conflict', excerpt: `${s[0]} / ${l[0]}` })
  if (task === 'writing' && !AUDIENCE.test(text)) out.push({ id: 'no-audience' })
  if (text.split(/\s+/).filter(Boolean).length < 4) out.push({ id: 'too-short' })
  const ref = /^(?:ça|cela|ceci|it|this|that)(?!\p{L})/iu.exec(text); if (ref && !text.includes('\uE000')) out.push({ id: 'unclear-reference', excerpt: ref[0] })
  return out
}

export function optimize(input: string, { mode, engine }: { mode: Mode; engine: Engine }): Optimized {
  const original = input.trim(), language = detectLanguage(original), { task } = classify(original)
  const counts: Record<ChangeId, number> = { filler: 0, duplicate: 0, sections: 0, constraints: 0 }
  const done = (text: string, amb: Optimized['ambiguities']): Optimized => ({
    text, original, language, task, ambiguities: amb, tokensBefore: estimateTokens(original), tokensAfter: estimateTokens(text),
    changes: (Object.keys(counts) as ChangeId[]).filter(k => counts[k]).map(id => ({ id, count: counts[id] }))
  })
  if (!original) return done('', [])
  const { out, isBlock, restore } = protect(original), amb = ambiguities(out, task)

  // Already organised by its author: clean each line and leave the order alone.
  if (/^#{1,6} /m.test(out) || (out.match(/^\s*(?:[-*•]|\d+[.)]) /gm)?.length ?? 0) >= 3) {
    let seen = new Set<string>()
    const lines = out.split('\n').flatMap(line => {
      if (!line.trim()) return ['']
      if (/^#{1,6} /.test(line)) { seen = new Set(); return [line] }
      const [, lead = '', body = ''] = /^(\s*(?:[-*•] |\d+[.)] )?)(.*)$/.exec(line)!, c = clean(body, language === 'fr'); counts.filler += c.hits
      if (!c.text) return []
      const k = keyOf(c.text); if (k && !isBlock(c.text)) { if (seen.has(k)) { counts.duplicate++; return [] } seen.add(k) }
      return [lead + c.text]
    })
    return done(restore(lines.join('\n').replace(/\n{3,}/g, '\n\n').trim()) || original, amb)
  }

  const seen = new Set<string>(), units: string[] = [], blocks: string[] = []
  for (const s of sentences(out)) {
    if (isBlock(s)) { blocks.push(s); continue }
    const c = clean(s, language === 'fr'); counts.filler += c.hits; if (!c.text) continue
    const k = keyOf(c.text); if (k) { if (seen.has(k)) { counts.duplicate++; continue } seen.add(k) }
    units.push(c.text)
  }
  if (!units.length && !blocks.length) { counts.filler = 0; return done(original, amb) }

  const groups: Record<Section, string[]> = { goal: [], context: [], constraints: [], format: [] }
  for (const u of units) groups[sectionOf(u)].push(u)
  const extra = engine === 'templates' && mode !== 'short' && units.length
    ? [...ADD[task], ...(mode === 'detailed' ? [ASK] : [])].filter(a => !a.skip.test(out)).slice(0, mode === 'balanced' ? 2 : 9).map(a => a[language]) : []
  counts.constraints = extra.length
  const used = ORDER.filter(s => groups[s].length || (s === 'constraints' && extra.length))

  let body: string
  if (mode === 'short' || used.length < 2 || (units.length + extra.length < 3 && mode !== 'detailed')) body = [...units, ...extra].join(' ')
  else {
    counts.sections = used.length
    body = used.map(s => {
      const list = s === 'constraints' ? [...groups[s], ...extra] : groups[s]
      return `## ${TITLES[language][s]}\n${s === 'goal' && list.length > 3 ? list.map((x, i) => `${i + 1}. ${x}`).join('\n') : s === 'constraints' || (list.length > 2 && s !== 'goal') ? list.map(x => `- ${x}`).join('\n') : list.join(' ')}`
    }).join('\n\n')
  }
  return done(restore([body, ...blocks].filter(Boolean).join('\n\n')), amb)
}

/** What a local model is asked to do when the person picks the Ollama engine. */
export function localModelInstruction(text: string, mode: Mode): string {
  const size = { short: 'as short as possible', balanced: 'balanced between precision and length', detailed: 'detailed and well organised' }[mode]
  return `Rewrite the prompt between <prompt> tags so that another AI understands it better. Make it ${size}. Keep its language, intent, facts, numbers, names, code, links and quotes exactly. Do not answer it. Do not invent requirements. Reply with the rewritten prompt only.\n\n<prompt>\n${text}\n</prompt>`
}
