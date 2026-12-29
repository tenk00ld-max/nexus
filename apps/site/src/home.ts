import { CLAUDE_MODELS, modelFromOllama, MODES, optimize, PRIORITIES, route, type Mode, type Priority, type ReasonId } from '@nexus/core'
import './page.ts'
import { startBuddy } from './companion.ts'
import { startSpace } from './space.ts'
import { SITE } from './config.ts'
import { latestRelease } from './release.ts'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const space = startSpace()

function choice<T extends string>(box: HTMLElement, options: readonly T[], start: T, pick: (v: T) => void) {
  const all = options.map(o => { const b = document.createElement('button'); b.type = 'button'; b.textContent = o[0]!.toUpperCase() + o.slice(1); b.setAttribute('aria-pressed', String(o === start)); b.onclick = () => { all.forEach(x => x.setAttribute('aria-pressed', String(x === b))); pick(o) }; return b })
  box.append(...all)
}

// Router
const models = [...CLAUDE_MODELS, { ...modelFromOllama({ name: 'local', size: 5e9 }), name: 'A local model' }], blocked = new Set<string>(); let priority: Priority = 'balanced'
const WHY: Record<ReasonId, string> = { manual: 'your choice', off: 'router off', 'task-strength': 'it is good at this kind of task', 'fits-complexity': 'it matches the difficulty', 'light-enough': 'a light model is enough', priority: 'it follows your priority', local: 'it runs on your PC', 'only-choice': 'it is the only one left', vision: 'it can see images' }
const text = $<HTMLTextAreaElement>('router-text')
function showRoute() {
  const r = route(text.value, models, { enabled: true, priority, blocked: [...blocked] }), out = $('router-out')
  if (!r) return out.replaceChildren('Every model is blocked, so nothing would be sent.')
  const b = document.createElement('strong'); b.textContent = r.model.name
  out.replaceChildren(b, `Task: ${r.classification.task}. Difficulty: ${Math.round(r.classification.complexity * 100)}%. Chosen because ${r.reasons.map(x => WHY[x]).join(', and ')}.`)
}
choice($('router-priority'), PRIORITIES, priority, p => { priority = p; showRoute() })
for (const m of models) { const l = document.createElement('label'), i = document.createElement('input'); i.type = 'checkbox'; i.checked = true; i.onchange = () => { blocked[i.checked ? 'delete' : 'add'](m.id); showRoute() }; l.append(i, m.name); $('router-models').append(l) }
document.querySelectorAll<HTMLButtonElement>('.tries button').forEach(b => { b.onclick = () => { text.value = b.textContent!; showRoute() } })
text.oninput = showRoute; showRoute()

// Prompt OP
let mode: Mode = 'balanced'; const input = $<HTMLTextAreaElement>('op-in')
const CHANGE = { filler: 'padding removed', duplicate: 'repeats removed', sections: 'sections', constraints: 'constraints added' }
function showPrompt() {
  const r = optimize(input.value, { mode, engine: 'templates' }); $('op-out').textContent = r.text
  $('op-note').textContent = r.text && r.text !== r.original ? `${r.changes.map(c => `${CHANGE[c.id]} (${c.count})`).join(', ')}. About ${r.tokensBefore} tokens before, ${r.tokensAfter} after.` : 'Nothing to improve here.'
}
choice($('op-mode'), MODES, mode, m => { mode = m; showPrompt() }); input.oninput = showPrompt; showPrompt()

// Download. Always the latest release, read from GitHub at each visit. "Coming soon" until one is published.
const set = (id: string, t: string) => { $(id).textContent = t }, link = $<HTMLAnchorElement>('rel-link')
latestRelease(SITE.repository).then(r => {
  if (!r) return
  const version = r.version.replace(/^v/, '')
  set('rel-title', `NEXUS ${version}`); set('rel-text', 'The latest version, straight from GitHub.'); set('rel-version', version); set('rel-size', `${(r.size / 1e6).toFixed(0)} MB`); set('rel-date', new Date(r.date).toLocaleDateString('en', { dateStyle: 'long' }))
  link.href = r.link; link.hidden = false; $('rel-steps').hidden = false
  // On a PC with Windows the other buttons start the download at once. Elsewhere they lead to this section.
  if (/Windows/.test(navigator.userAgent)) document.querySelectorAll<HTMLAnchorElement>('[data-get]').forEach(a => { a.href = r.link; a.title = `NEXUS ${version} for Windows` })
  if (r.notes) { const n = $('rel-notes'); n.hidden = false; n.querySelector('pre')!.textContent = r.notes }
}, () => {
  // GitHub limits how often one address may ask. Its own page always works.
  set('rel-title', 'Get it on GitHub'); set('rel-text', 'The latest version could not be read from here. The GitHub page of the project lists every version.'); for (const id of ['rel-version', 'rel-size', 'rel-date']) set(id, 'See GitHub')
  link.href = `https://github.com/${SITE.repository}/releases`; link.textContent = 'Open GitHub'; link.hidden = false
})

startBuddy(space)
