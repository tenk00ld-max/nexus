import { ASKS, CONCISE, EFFORTS, MODES, parseAsk, parseSplit, SPLITS, type Asks, type Concise, type Effort, type Mode, type Split } from '@nexus/core'
import { translate, type Key } from './i18n.ts'
import { api, attempt, open, save, setDraft, useNexus } from './store.ts'

type Two = [en: string, fr: string]
export interface Choice { id: string; name: string; note?: string }
export interface Command {
  name: string; what: Two; group: 'nexus' | 'claude' | 'prompt' | 'skill'
  /** Second step: what can follow the command. */
  choices?: () => Choice[]
  /** Does its work here. Gets what was chosen or typed after the name. */
  run?: (arg: string) => void
  /** Text put in the box for the person to finish. */
  fill?: Two
  /** Goes to Claude Code as it is. */
  native?: boolean
  /** Opens a tool of the composer. */
  tool?: 'color' | 'improve' | 'folder' | 'attach' | 'palette'
}
const say = (m: Two) => m[useNexus.getState().settings.language === 'fr' ? 1 : 0]
const t = (k: Key) => translate(useNexus.getState().settings.language, k)
const chat = () => { const s = useNexus.getState(); return s.conversations.find(c => c.id === s.active) }

export const COMMANDS: Command[] = [
  { name: 'color', group: 'nexus', tool: 'color', what: ['Pick a colour on a wheel and put its code in the message', 'Choisir une couleur sur une roue et mettre son code dans le message'] },
  { name: 'op', group: 'nexus', tool: 'improve', what: ['Improve what is written with Prompt OP', 'Améliorer ce qui est écrit avec Prompt OP'], choices: () => MODES.map(m => ({ id: m, name: t(m), note: t(`${m}Note` as Key) })), run: m => void save({ promptOp: { ...useNexus.getState().settings.promptOp, mode: m as Mode } }) },
  { name: 'model', group: 'nexus', what: ['Change the model', 'Changer de modèle'], run: id => useNexus.setState({ pickedModel: id === 'auto' ? null : id }), choices: () => [{ id: 'auto', name: t('auto'), note: t('autoNote') }, ...useNexus.getState().models.filter(m => !useNexus.getState().settings.router.blocked.includes(m.id)).map(m => ({ id: m.id, name: m.name }))] },
  { name: 'effort', group: 'nexus', what: ['Choose how hard Claude thinks', 'Choisir à quel point Claude réfléchit'], run: e => void save({ effort: e as Effort | 'auto' }), choices: () => (['auto', ...EFFORTS] as const).map(e => ({ id: e, name: t(`ef.${e}`), note: t(`efn.${e}`) })) },
  { name: 'split', group: 'nexus', what: ['Give unrelated tasks their own conversation', 'Donner sa propre discussion à chaque sujet différent'], run: x => void save({ split: x as Split }), choices: () => SPLITS.map(x => ({ id: x, name: t(`sp.${x}`), note: t(`spn.${x}`) })) },
  { name: 'web', group: 'nexus', what: ['Let Claude search the web, or not', 'Laisser Claude chercher sur le web, ou non'], choices: () => [{ id: 'on', name: t('webOn') }, { id: 'off', name: t('webOff') }], run: x => void save({ web: x === 'on' }) },
  { name: 'access', group: 'nexus', what: ['Let Claude ask to use this PC, or not', 'Laisser Claude demander à utiliser ce PC, ou non'], choices: () => [{ id: 'on', name: t('webOn'), note: t('accessOn') }, { id: 'off', name: t('webOff'), note: t('accessOff') }], run: x => void save({ access: x === 'on' }) },
  { name: 'link', group: 'nexus', what: ['Open Link: the office, the tasks and your team', 'Ouvrir Link : le bureau, les tâches et ton équipe'], run: () => useNexus.setState({ view: 'link' }) },
  { name: 'month', group: 'nexus', what: ['Look back on your month', 'Revoir ton mois en images'], run: () => useNexus.setState({ view: 'month' }) },
  { name: 'buddy', group: 'nexus', what: ['Dress your buddy', 'Habiller ton buddy'], run: () => useNexus.setState({ view: 'settings', tab: 'buddy' }) },
  { name: 'dictate', group: 'nexus', what: ['Speak instead of typing (Ctrl+D)', 'Parler au lieu d’écrire (Ctrl+D)'], run: () => void dispatchEvent(new Event('nexus:dictate')) },
  { name: 'temporary', group: 'nexus', what: ['Start a conversation that is never kept', 'Commencer une discussion qui n’est jamais gardée'], run: () => void open(null, null, true) },
  { name: 'skills', group: 'nexus', what: ['Look for skills and connectors', 'Chercher des skills et des connecteurs'], run: () => useNexus.setState({ view: 'integrations' }) },
  { name: 'concise', group: 'nexus', what: ['Shorter answers that keep everything useful', 'Des réponses courtes qui gardent tout l’utile'], run: c => void save({ concise: c as Concise }), choices: () => CONCISE.map(c => ({ id: c, name: t(`cc.${c}`), note: t(`ccn.${c}`) })) },
  { name: 'questions', group: 'nexus', what: ['Let Claude ask before it works', 'Laisser Claude poser des questions avant de travailler'], run: a => void save({ asks: a as Asks }), choices: () => ASKS.map(a => ({ id: a, name: t(`as.${a}`), note: t(`asn.${a}`) })) },
  { name: 'theme', group: 'nexus', what: ['Change the look of NEXUS', 'Changer l’apparence de NEXUS'], choices: () => useNexus.getState().settings.themes.map(x => ({ id: x.name, name: x.name })), run: n => { const s = useNexus.getState().settings, x = s.themes.find(y => y.name === n); if (x) void save({ theme: { ...x, wallpaper: x.wallpaper ?? s.theme.wallpaper } }) } },
  { name: 'folder', group: 'nexus', tool: 'folder', what: ['Choose where Claude works', 'Choisir où Claude travaille'] },
  { name: 'attach', group: 'nexus', tool: 'attach', what: ['Attach files', 'Joindre des fichiers'] },
  { name: 'search', group: 'nexus', tool: 'palette', what: ['Find a conversation or a page (Ctrl+K)', 'Trouver une discussion ou une page (Ctrl+K)'] },
  { name: 'new', group: 'nexus', what: ['Start a new conversation', 'Commencer une nouvelle discussion'], run: () => void open(null) },
  { name: 'clear', group: 'nexus', what: ['Same as /new: Claude starts from nothing', 'Comme /new : Claude repart de zéro'], run: () => void open(null) },
  { name: 'rename', group: 'nexus', what: ['Rename this conversation: /rename new name', 'Renommer la discussion : /rename nouveau nom'], fill: ['/rename ', '/rename '], run: async n => { const c = chat(); if (!c || !n) return; const r = await attempt(api.editConversation(c.id, { title: n })); if (r) useNexus.setState(s => ({ conversations: s.conversations.map(x => x.id === r.id ? r : x) })) } },
  { name: 'export', group: 'nexus', what: ['Save this conversation as a Markdown file', 'Enregistrer la discussion en fichier Markdown'], run: () => { const s = useNexus.getState(), c = chat(); if (c) void attempt(api.saveText(`${c.title.replace(/[\\/:*?"<>|]/g, ' ').trim()}.md`, `# ${c.title}\n\n${s.messages.map(m => `**${m.role === 'user' ? s.settings.person.name || t('guest') : 'Claude'}**\n\n${parseSplit(m.text).text}`).join('\n\n---\n\n')}\n`)) } },
  { name: 'copy', group: 'nexus', what: ['Copy the last answer', 'Copier la dernière réponse'], run: () => { const m = useNexus.getState().messages.findLast(m => m.role === 'assistant'); if (m) void navigator.clipboard.writeText(parseAsk(parseSplit(m.text).text).text || m.text) } },
  { name: 'compact', group: 'claude', native: true, what: ['Sum up the conversation so it costs less to go on', 'Résumer la discussion pour que la suite coûte moins'] },
  { name: 'context', group: 'claude', native: true, what: ['See what fills Claude’s memory', 'Voir ce qui remplit la mémoire de Claude'] },
  { name: 'usage', group: 'claude', native: true, what: ['See how much of your plan is used', 'Voir ce que tu as utilisé de ton forfait'] },
  { name: 'recap', group: 'claude', native: true, what: ['A short reminder of where you are', 'Un petit rappel d’où tu en es'] },
  { name: 'init', group: 'claude', what: ['Write a CLAUDE.md that explains your folder', 'Écrire un CLAUDE.md qui explique ton dossier'], fill: ['Read this folder, then write a CLAUDE.md at its root for a future Claude: what the project is, how it is built, launched and tested, how the code is organised, and the habits to respect. Only what the files show, nothing obvious, under 80 lines.', 'Lis ce dossier, puis écris un CLAUDE.md à la racine pour un futur Claude : ce qu’est le projet, comment le construire, le lancer et le tester, comment le code est rangé, et les habitudes à respecter. Seulement ce que montrent les fichiers, rien d’évident, moins de 80 lignes.'] },
  { name: 'review', group: 'claude', what: ['Look for real bugs in the code of your folder', 'Chercher de vrais bugs dans le code de ton dossier'], fill: ['Review the code of this folder. Report only real problems you have checked by reading the code: the file and line, what goes wrong and in which case, and the fix. Most serious first. Area to look at: ', 'Relis le code de ce dossier. Donne seulement de vrais problèmes, vérifiés en lisant le code : le fichier et la ligne, ce qui casse et dans quel cas, et la correction. Le plus grave d’abord. Partie à regarder : '] },
  { name: 'security-review', group: 'claude', what: ['Look for security holes', 'Chercher des failles de sécurité'], fill: ['Look for security holes in the code of this folder: untrusted input, secrets, access rights, injections, dependencies. For each: file and line, how it could be abused, how serious it is, and the fix. Nothing theoretical.', 'Cherche les failles de sécurité dans le code de ce dossier : données non fiables, secrets, droits d’accès, injections, dépendances. Pour chacune : fichier et ligne, comment on pourrait en abuser, la gravité, et la correction. Rien de théorique.'] },
  { name: 'simplify', group: 'claude', what: ['Make code simpler without changing what it does', 'Simplifier du code sans changer ce qu’il fait'], fill: ['Simplify this code without changing what it does: remove duplication, dead code and needless steps, and say in one line per change why it is safe. Code: ', 'Simplifie ce code sans changer ce qu’il fait : enlève les répétitions, le code mort et les étapes inutiles, et dis en une ligne par changement pourquoi c’est sans risque. Code : '] },
  { name: 'debug', group: 'claude', what: ['Find where a bug comes from, then fix it', 'Trouver d’où vient un bug, puis le corriger'], fill: ['Find the real cause of this bug before changing anything, prove it, then make the smallest fix. What happens: … What should happen: … Error message: …', 'Trouve la vraie cause de ce bug avant de changer quoi que ce soit, prouve-la, puis fais la plus petite correction. Ce qui se passe : … Ce qui devrait se passer : … Message d’erreur : …'] },
  { name: 'plan', group: 'prompt', what: ['A plan first, the work after your go-ahead', 'Un plan d’abord, le travail après ton accord'], fill: ['Before doing anything, give me a plan: the steps in order, what each one changes, and what could go wrong. Wait for my go-ahead. Project: ', 'Avant de faire quoi que ce soit, donne-moi un plan : les étapes dans l’ordre, ce que chacune change, et ce qui peut mal se passer. Attends mon accord. Projet : '] },
  { name: 'explain', group: 'prompt', what: ['Explain something simply', 'Expliquer simplement'], fill: ['Explain this to me simply, with one concrete example, then the mistake people make most often: ', 'Explique-moi ça simplement, avec un exemple concret, puis l’erreur que les gens font le plus : '] },
  { name: 'ideas', group: 'prompt', what: ['Ten ideas, then the best three', 'Dix idées, puis les trois meilleures'], fill: ['Give me ten ideas that are really different from each other, not the obvious ones, then pick the best three and say why. Subject: ', 'Donne-moi dix idées vraiment différentes entre elles, pas les évidentes, puis choisis les trois meilleures et dis pourquoi. Sujet : '] },
  { name: 'compare', group: 'prompt', what: ['Compare options and settle on one', 'Comparer des options et en choisir une'], fill: ['Compare these options in a table on what really matters for my case, then recommend one and say when you would change your mind. Options: … My case: …', 'Compare ces options dans un tableau sur ce qui compte vraiment dans mon cas, puis conseille-m’en une et dis dans quel cas tu changerais d’avis. Options : … Mon cas : …'] },
  { name: 'roast', group: 'prompt', what: ['An honest opinion, without mercy', 'Un avis honnête, sans pitié'], fill: ['Judge this without mercy but fairly: the three biggest weaknesses, what is really good, and the one change that would help most. Here it is: ', 'Juge ça sans pitié mais avec justesse : les trois plus gros défauts, ce qui est vraiment bien, et le seul changement qui aiderait le plus. Voilà : '] }
]
/** Skills Claude Code last said it had, ready to call by name. */
export const skillsKnown = (): string[] => { try { return JSON.parse(localStorage.skills ?? '[]') } catch { return [] } }
export const rememberSkills = (names: string[]) => { if (names.length) localStorage.skills = JSON.stringify(names.slice(0, 200)) }
const all = (): Command[] => [...COMMANDS, ...(useNexus.getState().settings.claude.skills ? skillsKnown().filter(n => !COMMANDS.some(c => c.name === n)).map((name): Command => ({ name, group: 'skill', what: ['Your skill', 'Ton skill'], fill: [`Use the “${name}” skill to `, `Utilise le skill « ${name} » pour `] })) : [])]

export interface Slash { from: number; command: Command | null; items: { id: string; name: string; note: string; group?: Command['group'] }[] }
const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
/** What the menu shows for the text before the caret, or null when no command is being typed. */
export function slashAt(text: string, caret: number): Slash | null {
  const before = text.slice(0, caret), arg = /(?:^|\s)\/([\w-]+) ((?:(?!\s\/)[^\n])*)$/.exec(before)
  if (arg) {
    const command = all().find(c => c.name === arg[1] && c.choices); if (!command) return null
    const items = command.choices!().filter(c => plain(c.name).includes(plain(arg[2]!)) || c.id.startsWith(arg[2]!)).map(c => ({ id: c.id, name: c.name, note: c.note ?? '' })); return items.length ? { from: before.length - arg[1]!.length - arg[2]!.length - 2, command, items } : null
  }
  const m = /(^|\s)\/([\w-]*)$/.exec(before); if (!m) return null
  const from = before.length - m[2]!.length - 1, q = plain(m[2]!), start = !before.slice(0, from).trim()
  const items = all().filter(c => (start || !c.native && c.name !== 'rename') && // these two must be alone in a message
     (plain(c.name).includes(q) || (q.length > 2 && plain(say(c.what)).includes(q)))).sort((a, b) => Number(plain(b.name).startsWith(q)) - Number(plain(a.name).startsWith(q)))
  return items.length ? { from, command: null, items: items.map(c => ({ id: c.name, name: `/${c.name}`, note: say(c.what), group: c.group })) } : null
}
export const commandNamed = (n: string) => all().find(c => c.name === n)
/** Settings typed one after the other at the start of a message are applied, and what follows is the message. */
export function runFirst(text: string): string {
  for (let left = text.trimStart(); ; ) {
    const m = /^\/([\w-]+)\s+/.exec(left), c = m && commandNamed(m[1]!), rest = m ? left.slice(m[0].length) : ''
    const fits = (n: string) => plain(rest.slice(0, n.length)) === plain(n) && /^(\s|$)/.test(rest.slice(n.length)), x = c?.choices?.().flatMap(x => [x.name, x.id].filter(fits).map(n => ({ id: x.id, n }))).sort((a, b) => b.n.length - a.n.length)[0]
    if (!x) return left
    c!.run!(x.id); left = rest.slice(x.n.length).trimStart()
  }
}
/** A whole message that is one of NEXUS's own commands: done here, never sent. */
export function runTyped(text: string): boolean {
  const m = /^\/([\w-]+)(?:\s+([\s\S]*))?$/.exec(text.trim()), c = m && commandNamed(m[1]!); if (!m || !c?.run || c.tool) return false
  const arg = (m[2] ?? '').trim(); if (arg && !c.choices && c.name !== 'rename') return false // “/copy this file to…” is a message
  if ((c.choices || c.name === 'rename') && !arg) return true
  const pick = c.choices?.().find(x => x.id === arg || plain(x.name) === plain(arg)); if (c.choices && !pick) return true
  setDraft({ text: '', original: null }); c.run(pick?.id ?? arg); return true
}
