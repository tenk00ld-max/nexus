import type { Mode } from './prompt-op.ts'

const SIZE: Record<Mode, string> = {
  short: 'Shortest form that loses nothing: no headings, a few tight sentences or a short list.',
  balanced: 'As long as the request deserves: headings only when there is more than one thing to do.',
  detailed: 'Fully laid out, so that someone who knows nothing of the project could do the work without guessing.'
}
const HEADS = {
  fr: { goal: 'Objectif', context: 'Contexte', todo: 'À faire', limits: 'Contraintes', done: 'C’est réussi quand', ask: 'À clarifier' },
  en: { goal: 'Goal', context: 'Context', todo: 'To do', limits: 'Constraints', done: 'Done when', ask: 'To clarify' }
}
const EXAMPLE = {
  fr: `<message>
slt jvoudrais un bot discord qui dit bjr au nouveau, genre avec leur pseudo, et ossi une commande /top. fait simple stp
</message>
<prompt>
## Objectif
Je voudrais un bot Discord qui accueille les nouveaux membres et propose une commande de classement.

## À faire
1. Envoyer un message de bienvenue à chaque nouveau membre, avec son pseudo.
2. Ajouter une commande \`/top\`.

## Contraintes
- Fais simple.
- Le langage et l’hébergement ne sont pas précisés : choisis ce qui te semble le mieux.

## C’est réussi quand
- Un nouveau membre reçoit un message qui contient son pseudo.
- \`/top\` répond sans erreur.

## À clarifier
- Que doit classer \`/top\` : les messages, le temps en vocal, autre chose ?
</prompt>`,
  en: `<message>
hey i want a discord bot that says hi to new ppl, with their name, and also a /top command. keep it simple pls
</message>
<prompt>
## Goal
I want a Discord bot that welcomes new members and offers a ranking command.

## To do
1. Send a welcome message to every new member, with their name.
2. Add a \`/top\` command.

## Constraints
- Keep it simple.
- The language and hosting are open: choose what you think is best.

## Done when
- A new member gets a message that contains their name.
- \`/top\` answers without an error.

## To clarify
- What should \`/top\` rank: messages, time in voice, something else?
</prompt>`
}
/** Instructions for the model that rewrites a prompt. Written for Claude, which follows clear goals better than tricks. */
export function rewriter(mode: Mode, language: 'fr' | 'en' = 'en') {
  const h = HEADS[language]
  return `You turn a person's raw message into the best prompt for Claude, the AI that will do the work. You never answer the message and never do the work yourself.

How:
1. Understand what the person really wants, and why. Use <conversation> and <project>, when given, to replace "it", "that" or "like before" by what they mean.
2. Keep every request, detail, wish and example. Two requests in one sentence become two items. Lose nothing, even something said in passing.
3. Correct spelling, chat abbreviations and mixed-up sentences. The person still speaks: their "I" stays "I", and they address Claude directly.
4. Put the goal first, then what helps to reach it.

Language: ${language === 'fr' ? 'write the whole prompt in French, headings included.' : 'write the whole prompt in the language of the message, headings included.'}

Layout: a simple question or a single small task becomes one or two clear sentences without any heading. Anything larger uses these headings, each on its own line, and only those that have something real to say:
## ${h.goal}: the result wanted, and what it is for
## ${h.context}: what exists, who it is for, what was already tried
## ${h.todo}: a numbered list, one request per item, in the order the work should happen
## ${h.limits}: limits, tastes, what must not change
## ${h.done}: things one can check, drawn from the requests themselves
## ${h.ask}: only what is truly unclear and would change the result, as short questions

Size: ${SIZE[mode]}

Never add a feature, a figure, a technology or a preference the person did not give. Everything you know comes from the message, <conversation> and <project>: never mention the folder, system, date or tools you are running with. If the person leaves a choice open, say it is open. Copy code, paths, links, names, numbers, colours and quotes exactly.

Reply with the prompt between <prompt> and </prompt>, and nothing else.

Example:
${EXAMPLE[language]}`
}

export interface RewriteContext { conversation: { role: string; text: string }[]; project: string }
const cut = (t: string, n: number) => t.length > n ? `${t.slice(0, n)}…` : t
/** The message to rewrite, with just enough of what came before to understand it. */
export const rewriteRequest = (text: string, c: RewriteContext) => [
  c.project && `<project>\n${cut(c.project, 1200)}\n</project>`,
  c.conversation.length && `<conversation>\n${c.conversation.slice(-4).map(m => `${m.role}: ${cut(m.text.replace(/\s+/g, ' '), 500)}`).join('\n')}\n</conversation>`,
  `<message>\n${text}\n</message>`, 'Rewrite <message> as a prompt.'].filter(Boolean).join('\n\n')

const EXACT = /```[\s\S]*?```|`[^`\n]+`|https?:\/\/[^\s<>"'»”)]*[^\s<>"'»”).,;:!?]|@?"[^"\n]{2,300}"|«[^»\n]{2,300}»|(?:[A-Za-z]:\\|\/)[\w.-]+(?:[\\/][\w. -]*[\w-]+)+(?:\.\w+)?|#[0-9a-fA-F]{6}\b|\b\d[\d.,:]*\d\b|\b\d+\b/g
const loose = (s: string) => s.toLowerCase().replace(/[\s"«»“”`]/g, '')
/** Exact things (code, links, paths, numbers, quotes) that a rewrite dropped. */
export function lost(original: string, rewritten: string): string[] {
  const have = loose(rewritten); return [...new Set(original.match(EXACT) ?? [])].filter(x => !have.includes(loose(x)))
}
/** Cleans a rewrite and puts back what it dropped. '' when it cannot be used. */
export function settle(original: string, raw: string, fr: boolean): string {
  let t = raw.replace(/<think>[\s\S]*?<\/think>/g, '').trim(); t = (/<prompt>([\s\S]*?)(?:<\/prompt>|$)/.exec(t)?.[1] ?? t).trim()
  t = (/^```(?:\w+)?\n([\s\S]*)\n```$/.exec(t)?.[1] ?? t).trim(); if (!t) return ''
  const gone = lost(original, t); if (gone.length > 25) return '' // that is no longer the same request
  const blocks = gone.filter(x => x.startsWith('```')), small = gone.filter(x => !x.startsWith('```'))
  return [t, small.length && `${fr ? 'À garder tel quel' : 'Keep exactly'}: ${small.join(', ')}`, ...blocks].filter(Boolean).join('\n\n')
}
