#!/usr/bin/env node
// Stands in for Claude Code: same arguments, same output lines. The message steers it.
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
const a = process.argv.slice(2), opt = n => a[a.indexOf(n) + 1], say = o => console.log(JSON.stringify(o))
if (a[0] === '--version') { console.log('9.9.9 (Claude Code)'); process.exit() }
if (a[0] === 'auth') { console.log('{ "loggedIn": true, "subscriptionType": "max" }'); process.exit() }
if (a[0] === 'plugin' || a[0] === 'mcp') {
  // Keeps what was installed beside itself, so that a change can be seen afterwards. The real set-up is never touched.
  const at = join(import.meta.dirname, 'fake-state.json'); let s; try { s = JSON.parse(readFileSync(at, 'utf8')) } catch { s = { plugins: { 'docs@official': true, 'emerald@synced': true }, servers: { docs: 'https://docs.example/mcp' } } }
  const save = () => writeFileSync(at, JSON.stringify(s)), [group, what, id] = a
  if (process.env.FAKE_LOG) appendFileSync(process.env.FAKE_LOG, JSON.stringify({ args: a, text: '' }) + '\n')
  if (group === 'plugin' && what === 'list') console.log(JSON.stringify({ installed: Object.entries(s.plugins).map(([id, enabled]) => ({ id, enabled, scope: 'user' })), available: [['docs', 'Write clear documents', 900], ['frontend-design', 'Distinctive interfaces that avoid the usual look', 1324406], ['playwright', 'Drive a real browser to test a page', 369627], ['code-review', 'Several reviewers look for bugs in a change', 483504], ['superpowers', 'A full way of working: plan, test, review', 1172374], ['skill-creator', 'Create and improve skills', 434110]].map(([name, description, installCount]) => ({ pluginId: `${name}@official`, name, description, marketplaceName: 'official', installCount, source: { source: 'url', url: `https://github.com/example/${name}.git` } })) }))
  else if (group === 'plugin') { if (what === 'install') s.plugins[id] = true; if (what === 'uninstall') delete s.plugins[id]; if (what === 'enable' || what === 'disable') s.plugins[id] = what === 'enable'; save(); console.log('done') }
  else if (what === 'list') console.log(['Checking MCP server health…', '', 'plugin:emerald:coffre: node server.js - ✔ Connected', ...Object.entries(s.servers).map(([n, u]) => `${n}: ${u} (HTTP) - ${n === 'docs' ? '✔ Connected' : '! Needs authentication'}`)].join('\n'))
  else { if (what === 'add') s.servers[a.at(-2)] = a.at(-1); if (what === 'remove') delete s.servers[a.at(-1)]; save(); console.log('done') }
  process.exit()
}
const lines = createInterface({ input: process.stdin })[Symbol.asyncIterator](), next = async () => JSON.parse((await lines.next()).value)
const text = (await next()).message.content.at(-1).text
const said = text.split('</earlier_conversation>').pop() // only what is new steers it
if (process.env.FAKE_LOG) appendFileSync(process.env.FAKE_LOG, JSON.stringify({ args: a, text }) + '\n')
if (a.includes('--replay-user-messages')) say({ type: 'user', message: { content: [{ type: 'text', text }] }, isReplay: true })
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
if (said.includes('SPLIT')) finish('Done with the first one.\n\n```split\n{"tasks":[{"title":"Pancake recipe","prompt":"Give me a pancake recipe"},{"title":"Trip to Lyon","prompt":"Plan two days in Lyon"}]}\n```')
if (said.includes('THINK')) { const e = event => say({ type: 'stream_event', event }); e({ type: 'content_block_start', content_block: { type: 'thinking' } }); e({ type: 'content_block_delta', delta: { type: 'thinking_delta', thinking: 'I compare the two options first.' } }); if (tools.includes('WebSearch')) use('q', 'WebSearch', { query: 'weather in Lyon' }); finish('It will be sunny in Lyon.') }
if (said.includes('DO IT')) { // asks before a command and before a file, like the real one
  const may = async (id, tool_name, input) => { say({ type: 'assistant', message: { content: [{ type: 'tool_use', id, name: tool_name, input }] } }); say({ type: 'control_request', request_id: `r-${id}`, request: { subtype: 'can_use_tool', tool_name, input } }); const r = (await next()).response; if (r.request_id !== `r-${id}`) throw new Error('wrong answer'); return r.response.behavior }
  finish(`node: ${await may('a', 'PowerShell', { command: 'node --version', description: 'Show the version of Node' })}, npm: ${await may('b', 'Bash', { command: 'npm --version' })}, file: ${await may('c', 'Write', { file_path: '/elsewhere/x.txt', content: 'hello' })}, other: ${await may('d', 'mcp__mail__send', {})}`)
}
const lent = a.includes('--mcp-config') ? JSON.parse(opt('--mcp-config')).mcpServers.nexus : null
const call = async (method, params) => (JSON.parse((await (await fetch(lent.url, { method: 'POST', headers: { authorization: `Bearer ${process.env.NEXUS_KEY}` }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) })).text()).split('data: ')[1])).result
if (said.includes('BROWSE')) { // one tool of NEXUS per line: name {arguments}
  const all = []; for (const [, name, input] of said.matchAll(/^(\w+) (\{.*\})$/gm)) { const args = JSON.parse(input); if (typeof args.ref === 'string') args.ref = Number(new RegExp(`\\[(\\d+)\\] \\S+ "${args.ref}"`).exec(all.join('\n'))?.[1]); const r = await call('tools/call', { name, arguments: args }), t = r.content.map(c => c.text ?? `${c.mimeType} ${c.data.length > 2000 ? 'full' : 'empty'}`).join('\n'); use(name + all.length, `mcp__nexus__${name}`, args, t, !!r.isError); all.push(`${r.isError ? 'ERROR ' : ''}${t}`) }
  finish('```text\n' + all.join('\n---\n') + '\n```')
}
if (said.includes('BUILD')) { // a plan, and a job that ends after the answer
  const plan = states => use('p', 'mcp__nexus__plan', { steps: ['Prepare', 'Build', 'Check'].map((text, i) => ({ text, state: states[i] })) }), jobs = tasks => say({ type: 'system', subtype: 'background_tasks_changed', tasks })
  plan(['done', 'doing', 'todo']); jobs([{ task_id: 'j', description: 'npm run build' }]); delta('The build is running.'); say({ type: 'result', is_error: false, result: 'x' }); await new Promise(r => setTimeout(r, 1500)); jobs([]); plan(['done', 'done', 'done'])
  say({ type: 'stream_event', event: { type: 'content_block_start', content_block: { type: 'text' } } }); finish('It is built.')
}
if (said.includes('LISTEN')) { delta('Working on it.'); const m = (await next()).message; say({ type: 'user', message: m, isReplay: true }); say({ type: 'result', is_error: false, result: 'Working on it.' }); finish(`\n\nI also read: ${m.content.at(-1).text}`) }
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
const tell = async () => { for (const w of reply.match(/\S+\s*/g)) { delta(w); if (process.env.FAKE_DELAY) await new Promise(r => setTimeout(r, Number(process.env.FAKE_DELAY))) }; say({ type: 'result', is_error: false, result: reply }) }
await tell()
// What came meanwhile gets its own turn, until nothing more can come.
for (let l = await lines.next(); !l.done; l = await lines.next()) { const { type, message } = JSON.parse(l.value); if (type === 'user') { say({ type, message, isReplay: true }); await tell() } }
