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

/** Measured on hidden tests: finds nearly as many buried mistakes as a higher effort, for much less. */
export const CARE_RULE = `When you change code or files, hold your work to this before you say it is done:
- Find the cause, not the symptom. Read every file that uses what you touch, and look for the same mistake elsewhere: other callers, copies, caches, saved data, texts and tests.
- Then attack your own change: what if it fails halfway, runs twice or at the same moment as something else, gets nothing, gets old data, or lands on a boundary? Was something true before that is no longer true?
- Fix what you find, add a test for it, and run the tests. Say plainly what you could not check.
Do this in few steps: read files together, and do not narrate it.`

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

/** What NEXUS does with a task that belongs in a conversation of its own. */
export type Split = 'auto' | 'ask' | 'off'
export const SPLITS: Split[] = ['auto', 'ask', 'off']
export interface Task { title: string; prompt: string; /** The conversation it was given, once opened. */ id?: string }
export const SPLIT_RULE = `One conversation, one subject. Before you write, sort what the last message asks.
Belongs here, so do it: the next step, a correction or a detail of what is being done; several parts of one project; anything that touches the same files; a small question answered in a few lines, whatever it is about.
Belongs elsewhere, so do NOT do it here: a real task (a text, a plan, code, a recipe, research…) on a subject unrelated to the rest. The app opens it in its own conversation and does it there at once.
- Unrelated tasks in one message: do only the first one here, and hand over each of the others.
- The conversation is about something else: write one short sentence saying you are opening it separately, hand it over, and stop.
To hand over, end the answer with exactly one block, one to four tasks:
\`\`\`split
{"tasks":[{"title":"two to five words","prompt":"the whole request, as the person would write it, in their language, with every detail needed: the new conversation knows nothing of this one"}]}
\`\`\`
Examples. "Write a poem for my mother, and make me a budget table": write the poem, hand over the table. After a talk about volcanoes, "write a cover letter for a bakery": hand it over. After writing a function, "now add tests": do it here. "For my shop: a name, a logo idea and a slogan": do it all here.`

const SPLIT_BLOCK = /(?:^|\n)[ \t]*```split[ \t]*\n([\s\S]*?)\n?[ \t]*```/
/** Takes the handed-over tasks out of an answer. While the block is still being written, only what comes before it is shown. */
export function parseSplit(text: string): { text: string; tasks: Task[] } {
  const m = SPLIT_BLOCK.exec(text); if (!m) return { text: text.replace(/(?:^|\n)[ \t]*```split[ \t]*(?:\n[\s\S]*)?$/, ''), tasks: [] }
  try {
    const list = JSON.parse(m[1]!).tasks, tasks: Task[] = (Array.isArray(list) ? list : []).flatMap((x: any) => typeof x?.prompt === 'string' && x.prompt.trim() ? [{ title: String(x.title ?? '').trim().slice(0, 80) || x.prompt.trim().slice(0, 60), prompt: x.prompt.trim(), ...(typeof x.id === 'string' ? { id: x.id } : {}) }] : []).slice(0, 4)
    if (tasks.length) return { text: `${text.slice(0, m.index).trimEnd()}\n\n${text.slice(m.index + m[0].length).trimStart()}`.trim(), tasks }
  } catch {}
  return { text, tasks: [] }
}
/** The same answer, with its handed-over tasks rewritten. */
export const withTasks = (text: string, tasks: Task[]) => text.replace(SPLIT_BLOCK, m => `${m.startsWith('\n') ? '\n' : ''}\`\`\`split\n${JSON.stringify({ tasks })}\n\`\`\``)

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
