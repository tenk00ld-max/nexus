/** How the AI answers: how much it writes, and whether it asks before it works. */
export type Concise = 'off' | 'on' | 'max'
export const CONCISE: Concise[] = ['off', 'on', 'max']
export type Asks = 'off' | 'auto' | 'first'
export const ASKS: Asks[] = ['off', 'auto', 'first']

const SHORT = `Write briefly, in complete and correct sentences. Start with the answer or the result.
Keep every fact, number, warning and step the person needs in order to act: brief never means incomplete.
Leave out greetings, repeating the question, announcing what you will do, saying the same thing twice, summaries of what you just said and closing offers.
When code changes, show only the changed parts with enough around them to find the place, unless the whole file is asked for or is new.`
const SHORTEST = `${SHORT}
Aim for the shortest answer that is still complete: often one to five sentences. Add detail only where leaving it out would cause a mistake.`
export const concisePrompt = (c: Concise) => c === 'on' ? SHORT : c === 'max' ? SHORTEST : ''

/** Characters of earlier conversation resent when an answer cannot continue a kept session. */
export const HISTORY_LIMIT: Record<Concise, number> = { off: 160_000, on: 60_000, max: 30_000 }
/** The end of a conversation, whole turns only, within a size. The last exchange always stays. */
export function recent<T extends { text: string }>(turns: T[], limit: number): T[] {
  let size = 0, from = turns.length
  while (from > 0 && ((size += turns[from - 1]!.text.length) <= limit || turns.length - from < 2)) from--
  return turns.slice(from)
}

export interface Question { question: string; options: string[]; multi: boolean }
const FORMAT = `To ask, end your message with exactly one block and nothing after it:
\`\`\`ask
{"questions":[{"question":"...","options":["...","..."],"multi":false}]}
\`\`\`
One to three questions, two to four short options each, the one you recommend first. The app shows them as buttons, and the person can always type something else, so never add an “other” option. "multi" is true when several options can be chosen. Write in the person's language. Once answered, do the work without asking again.`
export const asksPrompt = (a: Asks) => a === 'off' ? '' : `${a === 'auto'
  ? 'Before you create something for the person (a logo, a site, a text, a program) or make a large change, check that you know what only they can know: its name or subject, who it is for, the style they like, what it must contain. If something like that is missing, do not guess and do not start: ask first. Otherwise work without asking. Never ask about technical choices you can make yourself, and never when you are only asked to explain, answer or fix something clear.'
  : 'Before any task that makes or changes something, first ask the questions whose answers would most improve the result. Do not ask for a simple question.'}\n${FORMAT}`

/** Splits an answer from the questions it ends with. `asking` is true while the block is still being written. */
export function parseAsk(text: string): { text: string; questions: Question[]; asking: boolean } {
  const m = /(?:^|\n)[ \t]*```ask[ \t]*(?:\n|$)([\s\S]*)$/.exec(text); if (!m) return { text, questions: [], asking: false }
  const before = text.slice(0, m.index).trimEnd(), close = /\n?[ \t]*```/.exec(m[1]!), body = close ? m[1]!.slice(0, close.index) : m[1]!
  try {
    const list = JSON.parse(body).questions, questions: Question[] = (Array.isArray(list) ? list : []).flatMap((q: any) => {
      const options = Array.isArray(q?.options) ? [...new Set<string>(q.options.map((o: any) => String(typeof o === 'object' ? o?.label ?? '' : o).trim()).filter(Boolean))].slice(0, 6) : []
      return typeof q?.question === 'string' && q.question.trim() ? [{ question: q.question.trim(), options, multi: q.multi === true }] : []
    }).slice(0, 4)
    if (questions.length) return { text: before, questions, asking: false }
  } catch { if (!close) return { text: before, questions: [], asking: true } }
  return { text, questions: [], asking: false }
}
