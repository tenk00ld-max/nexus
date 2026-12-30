#!/usr/bin/env node
// Stands in for Claude Code: same arguments, same output lines. The message steers it.
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const a = process.argv.slice(2), opt = n => a[a.indexOf(n) + 1], say = o => console.log(JSON.stringify(o))
if (a[0] === '--version') { console.log('9.9.9 (Claude Code)'); process.exit() }
if (a[0] === 'auth') { console.log('{ "loggedIn": true, "subscriptionType": "max" }'); process.exit() }
const text = JSON.parse(readFileSync(0, 'utf8')).message.content.at(-1).text
const said = text.split('</earlier_conversation>').pop() // only what is new steers it
if (process.env.FAKE_LOG) appendFileSync(process.env.FAKE_LOG, JSON.stringify({ args: a, text }) + '\n')
const delta = t => say({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: t } } })
if (a.includes('--resume') && process.env.FAKE_LOST) { console.error(`No conversation found with session ID: ${opt('--resume')}`); say({ type: 'result', is_error: true }); process.exit(1) }
if (said.includes('FAIL')) { say({ type: 'result', is_error: true, result: 'Not logged in · Please run /login' }); process.exit(1) }
const tools = opt('--tools').split(',').filter(Boolean), user = opt('--setting-sources') === 'user', linked = !a.includes('--strict-mcp-config')
say({ type: 'system', subtype: 'init', claude_code_version: '9.9.9', tools, skills: user ? ['docs', 'pdf'] : [], mcp_servers: linked ? [{ name: 'plugin:emerald:coffre', status: 'connected' }, { name: 'link', status: 'connected' }] : [] }); console.log('not json')
const use = (id, name, input, content = 'ok', is_error = false) => { say({ type: 'assistant', message: { content: [{ type: 'tool_use', id, name, input }] } }); say({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, content, is_error }] } }) }
if (/MAKE|star map/.test(said)) {
  if (tools.includes('Skill')) use('s', 'Skill', { skill: 'docs' })
  if (linked) use('m', 'mcp__plugin_emerald_coffre__emerald_lis', {}, [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==' } }])
  if (tools.includes('Write')) { writeFileSync(join(process.cwd(), 'site.html'), '<h1>Hi</h1>'); use('w', 'Write', { file_path: join(process.cwd(), 'site.html') }); use('x', 'Write', { file_path: '/elsewhere/x.txt' }, 'denied', true) }
  const page = '```html\n<!doctype html>\n<title>Star map</title>\n<h1>Stars</h1>\n```\n\n```svg\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><circle cx="4.5" cy="4.5" r="4" fill="#FF7628"/></svg>\n```\n'; delta(page); say({ type: 'result', is_error: false, result: page }); process.exit()
}
const finish = (t, usage) => { delta(t); say({ type: 'result', is_error: false, result: t, usage }); process.exit() }
if (/^You turn a person/.test(opt('--system-prompt'))) finish(`## Goal\nBetter: ${/<message>\n([\s\S]*?)\n<\/message>/.exec(text)[1].slice(0, 60)}`)
if (/^\/(context|compact|usage|recap)/.test(text)) finish(`native ${text}`)
if (said.includes('ASK')) finish('<title>Star map colours</title>\n\nTwo details first.\n\n```ask\n{"questions":[{"question":"Which style?","options":["Sober","Wild"]},{"question":"Which parts?","options":["Menu","Footer"],"multi":true}]}\n```', { input_tokens: 1200, cache_read_input_tokens: 5000, output_tokens: 90 })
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
