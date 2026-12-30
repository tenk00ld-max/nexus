/** Things a program slipped into a message. The person never wrote them. */
const NOISE = /<(system-reminder|local-command-stdout|local-command-stderr|local-command-caveat|command-message|command-contents|task-notification|side-sessions-event|ci-monitor-event|ide_\w+)\b[^>]*>[\s\S]*?(?:<\/\1>|$)/gi
const MACHINE = /^(?:\[Request interrupted[^\]]*\]|Tool loaded\.|Caveat: The messages below|This session is being continued from a previous conversation|Continue from where you left off\.?$|\[SYSTEM NOTIFICATION)/i

/** What the person really wrote, or '' when a program wrote all of it. */
export function personText(raw: string): string {
  const t = raw.replace(NOISE, '')
    .replace(/<command-name>\s*(\/?[^<]*?)\s*<\/command-name>/gi, '$1').replace(/<command-args>([\s\S]*?)<\/command-args>/gi, ' $1')
    .replace(/<\/?pasted_content\b[^>]*>/gi, '').replace(/\n{3,}/g, '\n\n').trim()
  return MACHINE.test(t) ? '' : t
}

const HELLO = /^(?:(?:hello|hi|hey|bonjour|bonsoir|salut|coucou|slt|cc|wesh|yo)(?: (?:claude|nexus|toi|there))?[\s,!.…]+)+(?=\S)/iu
const ASKING = /^(?:(?:est[- ]ce que )?(?:tu (?:peux|peut|pourrais)|peux[- ]tu|pourrais[- ]tu)(?: me)? |(?:could|can|would) you (?:please )?|please |stp |svp |je (?:veux|voudrais|aimerais) que tu (?:me )?)/iu
const NOT_TITLE = /^(?:#+\s*)?(?:objectif|contexte|contraintes|format attendu|goal|context|constraints|expected format|tâches|tasks)\s*:?\s*$/i

/** A short name for a conversation, from its first message. */
export function titleFrom(raw: string, max = 52): string {
  const lines = personText(raw).replace(/```[\s\S]*?(?:```|$)/g, ' ').split('\n').map(l => l.replace(/^\s*(?:#{1,6}|[-*•>]|\d+[.)])\s+/, '').replace(/[*_`]{1,3}/g, '').replace(/@?"?(?:[a-z]:\\|~?\/)[^\s"]*[\\/]([^\s"\\/]+)"?/gi, '$1').replace(/\s+/g, ' ').trim()).filter(l => /[\p{L}\p{N}]/u.test(l) && !NOT_TITLE.test(l))
  let t = lines[0] ?? ''; if (!t) return ''
  if (t.length < 9 && lines[1]) t = `${t.replace(/[:.,\s]+$/, '')}: ${lines[1]}`
  t = t.replace(HELLO, '').replace(ASKING, '').trim() || t
  const first = /^.{12,}?[.!?](?=\s)/u.exec(t)?.[0]; if (first && first.length <= max) t = first
  if (t.length > max) t = `${t.slice(0, max + 1).replace(/\s+\S*$/, '').slice(0, max).replace(/[\s,;:([-]+$/, '')}…`
  return t.replace(/[.,;:\s]+$/, '').replace(/^\p{Ll}/u, c => c.toUpperCase())
}

/** Asks the AI to name the conversation inside its first answer: no second call, so almost no cost. */
export const TITLE_RULE = 'Only in your first reply of a conversation, start with a title for it on its own line: <title>three to six words, in the person’s language</title>. The app hides that line.'

/** Takes the title out of a stream before anyone sees it. */
export class TitleFilter {
  title = ''; private held = ''; private open = true
  push(text: string): string {
    if (!this.open) return text
    this.held += text; const h = this.held.trimStart(), tag = '<title>'
    if (h.length < tag.length ? tag.startsWith(h.toLowerCase()) : h.toLowerCase().startsWith(tag)) {
      const end = /^<title>([\s\S]*?)<\/title>\s*/i.exec(h)
      if (end) {
        if (h.length === end[0].length) return '' // more blank lines may follow
        this.title = tidyTitle(end[1]!); this.open = false; this.held = ''; return h.slice(end[0].length)
      }
      if (h.length < 300) return ''
    }
    this.open = false; const out = this.held; this.held = ''; return out
  }
  /** What was still held back when the answer ended. */
  end(): string {
    if (!this.open) return ''
    this.open = false; const m = /^\s*<title>([\s\S]*?)<\/title>\s*/i.exec(this.held), out = m ? this.held.slice(m[0].length) : this.held
    if (m) this.title = tidyTitle(m[1]!); this.held = ''; return out
  }
}
const tidyTitle = (t: string) => t.replace(/[<>*_`#"«»“”]/g, '').replace(/\s+/g, ' ').trim().replace(/\.$/, '').slice(0, 70)
