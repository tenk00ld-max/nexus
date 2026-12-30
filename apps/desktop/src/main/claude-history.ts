import { createReadStream, existsSync, readdirSync, statSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { basename, join, resolve, sep } from 'node:path'
import { createInterface } from 'node:readline'
import { personText, titleFrom } from '@nexus/core'
import type { Database } from './db.ts'

interface Line { type?: string; sessionId?: string; uuid?: string; cwd?: string; entrypoint?: string; timestamp?: string; customTitle?: string; aiTitle?: string; isSidechain?: boolean; isMeta?: boolean; isCompactSummary?: boolean; message?: { content?: string | { type?: string; text?: string }[] } }
export interface Transcript { id: string; title: string; at: number; cwd: string; entrypoint: string; messages: { role: 'user' | 'assistant'; text: string }[]; /** What 0.6.1 copied: used only to recognise its imports. */ raw: { count: number; first: string } }
/** What NEXUS remembers of a file it has read, so that an unchanged one is never read again. */
type Seen = Record<string, { size: number; at: number; /** It was brought in: if it is gone since, the person deleted it. */ kept?: boolean }>

const said = (c: string | { type?: string; text?: string }[] | undefined) => typeof c === 'string' ? c.trim() : Array.isArray(c) ? c.filter(b => b?.type === 'text' && typeof b.text === 'string').map(b => b.text).join('\n').trim() : ''

/** Reads one conversation line by line: these files can weigh hundreds of megabytes. */
export async function readTranscript(file: string): Promise<Transcript> {
  const t: Transcript = { id: basename(file, '.jsonl'), title: '', at: 0, cwd: '', entrypoint: '', messages: [], raw: { count: 0, first: '' } }, seen = new Set<string>(); let named = '', guessed = ''
  for await (const line of createInterface({ input: createReadStream(file, 'utf8'), crlfDelay: Infinity })) {
    // Results of tools are most of the weight and never shown, so they are not even parsed.
    if (!line || (line.includes('"type":"tool_result"') && line.includes('"tool_use_id"')) || !/"type":\s*"(?:user|assistant|custom-title|ai-title)"/.test(line)) continue
    let r: Line; try { r = JSON.parse(line) } catch { continue }
    if (r.type === 'custom-title') { named = r.customTitle ?? named; continue } if (r.type === 'ai-title') { guessed = r.aiTitle ?? guessed; continue }
    t.cwd ||= r.cwd ?? ''; t.entrypoint ||= r.entrypoint ?? ''; if (typeof r.sessionId === 'string') t.id = r.sessionId
    if ((r.type !== 'user' && r.type !== 'assistant') || r.isSidechain || r.isMeta || r.isCompactSummary) continue
    const raw = said(r.message?.content); if (!raw || (r.uuid && seen.has(r.uuid))) continue
    if (r.uuid) seen.add(r.uuid); if (r.timestamp) t.at = Math.max(t.at, Date.parse(r.timestamp) || 0)
    t.raw.count++; if (r.type === 'user') t.raw.first ||= raw
    const text = r.type === 'user' ? personText(raw) : raw; if (!text) continue
    // Claude writes many short notes while it works: they read as one answer.
    const last = t.messages.at(-1); if (last && last.role === 'assistant' && r.type === 'assistant') last.text += `\n\n${text}`; else t.messages.push({ role: r.type, text })
  }
  t.title = (named || guessed).trim().slice(0, 120) || titleFrom(t.messages.find(m => m.role === 'user')?.text ?? '')
  return t
}

export const claudeProjects = () => join(process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude'), 'projects')

/**
 * Copies the person's Claude Code conversations into NEXUS. The originals are only read. A conversation that went on
 * elsewhere is brought up to date, unless it was also continued here. Also puts right what 0.6.1 imported.
 */
export async function importClaudeHistory(db: Database, own: string, root = claudeProjects()): Promise<number> {
  if (!existsSync(root)) return 0
  const known = (db.setting('claudeHistory') as Seen | undefined) ?? {}, old = new Set((db.setting('importedClaudeSessions') as string[] | undefined) ?? []), files: { path: string; size: number; at: number }[] = []
  for (const d of readdirSync(root, { withFileTypes: true })) if (d.isDirectory()) for (const f of readdirSync(join(root, d.name))) if (f.endsWith('.jsonl') && !f.startsWith('agent-')) {
    const path = join(root, d.name, f); try { const s = statSync(path), k = known[basename(f, '.jsonl')]; if (!k || k.size !== s.size) files.push({ path, size: s.size, at: s.mtimeMs }) } catch { /* it left meanwhile */ }
  }
  const under = (dir: string, parent: string) => { const a = resolve(dir).toLowerCase(), b = resolve(parent).toLowerCase(); return a === b || a.startsWith(b + sep) }
  let changed = 0
  for (const f of files.sort((a, b) => a.size - b.size)) {
    const key = basename(f.path, '.jsonl')
    try {
      const t = await readTranscript(f.path), first = t.messages.find(m => m.role === 'user')
      // NEXUS's own conversations are already here, and other programs' scratch work is nobody's conversation.
      const skip = !first || t.entrypoint.startsWith('sdk') || (!!t.cwd && (under(t.cwd, own) || (under(t.cwd, tmpdir()) && !under(root, tmpdir()))))
      let c = db.imported(t.id)
      if (!c && (old.has(t.id) || old.has(key))) { c = db.likeImported(t.raw.first, t.raw.count); if (!c) { known[key] = { size: f.size, at: f.at }; continue } }
      if (!c && known[key]?.kept) { known[key] = { size: f.size, at: f.at, kept: true }; continue }
      if (skip) { if (c) { db.deleteConversation(c.id); changed++ } }
      else if (!c || !c.touched) { db.keepImport(c?.id ?? null, { source: t.id, title: c?.renamed ? c.title : t.title || 'Claude Code', at: t.at || f.at, messages: t.messages }); changed++ }
      known[key] = { size: f.size, at: f.at, ...(skip ? {} : { kept: true }) }
    } catch (e) { console.error('history', key, e) } // the file is tried again next time
    db.saveSetting('claudeHistory', known)
  }
  return changed
}
