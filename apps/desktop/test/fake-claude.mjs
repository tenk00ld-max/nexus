#!/usr/bin/env node
// Stands in for Claude Code: same arguments, same output lines. The message steers it.
import { appendFileSync, readFileSync } from 'node:fs'
const a = process.argv.slice(2), opt = n => a[a.indexOf(n) + 1], say = o => console.log(JSON.stringify(o))
if (a[0] === '--version') { console.log('9.9.9 (Claude Code)'); process.exit() }
if (a[0] === 'auth') { console.log('{ "loggedIn": true, "subscriptionType": "max" }'); process.exit() }
const text = JSON.parse(readFileSync(0, 'utf8')).message.content.at(-1).text
const said = text.split('</earlier_conversation>').pop() // only what is new steers it
if (process.env.FAKE_LOG) appendFileSync(process.env.FAKE_LOG, JSON.stringify({ args: a, text }) + '\n')
const delta = t => say({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: t } } })
if (a.includes('--resume') && process.env.FAKE_LOST) { console.error(`No conversation found with session ID: ${opt('--resume')}`); say({ type: 'result', is_error: true }); process.exit(1) }
if (said.includes('FAIL')) { say({ type: 'result', is_error: true, result: 'Not logged in · Please run /login' }); process.exit(1) }
say({ type: 'system', subtype: 'init' }); console.log('not json')
if (said.includes('SLOW')) { delta('first part'); await new Promise(r => setTimeout(r, 30000)) }
say({ type: 'rate_limit_event', rate_limit_info: { unifiedWindows: { five_hour: { utilization: 0.08, resetsAt: 1798581000 }, seven_day: { utilization: 0.42, resetsAt: 1798653600 } } } })
const reply = `This function reads the folder once and keeps the most recent file. It uses only Node.

\`\`\`ts
import { readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'

export async function newestFile(folder: string) {
  let newest: { path: string; time: number } | null = null
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    if (!entry.isFile()) continue
    const path = join(folder, entry.name)
    const { mtimeMs } = await stat(path)
    if (!newest || mtimeMs > newest.time) newest = { path, time: mtimeMs }
  }
  return newest?.path ?? null
}
\`\`\`

- **Empty folder:** returns \`null\`.
- **Missing folder:** throws, so your backup stops instead of saving nothing.
`
for (const w of reply.match(/\S+\s*/g)) { delta(w); if (process.env.FAKE_DELAY) await new Promise(r => setTimeout(r, Number(process.env.FAKE_DELAY))) }
say({ type: 'result', is_error: false, result: reply })
