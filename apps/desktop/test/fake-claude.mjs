#!/usr/bin/env node
// Stands in for Claude Code: same arguments, same output lines. The message steers it.
import { appendFileSync, readFileSync } from 'node:fs'
const a = process.argv.slice(2), opt = n => a[a.indexOf(n) + 1], say = o => console.log(JSON.stringify(o))
if (a[0] === '--version') { console.log('9.9.9 (Claude Code)'); process.exit() }
if (a[0] === 'auth') { console.log('{ "loggedIn": true }'); process.exit() }
const text = JSON.parse(readFileSync(0, 'utf8')).message.content.at(-1).text
if (process.env.FAKE_LOG) appendFileSync(process.env.FAKE_LOG, JSON.stringify({ args: a, text }) + '\n')
const delta = t => say({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: t } } })
if (a.includes('--resume') && process.env.FAKE_LOST) { console.error(`No conversation found with session ID: ${opt('--resume')}`); say({ type: 'result', is_error: true }); process.exit(1) }
if (text.includes('FAIL')) { say({ type: 'result', is_error: true, result: 'Not logged in · Please run /login' }); process.exit(1) }
say({ type: 'system', subtype: 'init' }); console.log('not json')
if (text.includes('SLOW')) { delta('first part'); await new Promise(r => setTimeout(r, 30000)) }
say({ type: 'rate_limit_event', rate_limit_info: { unifiedWindows: { five_hour: { utilization: 0.08, resetsAt: 1798581000 }, seven_day: { utilization: 0.42, resetsAt: 1798653600 } } } })
const reply = `Here is a **plan** from ${opt('--model')}.\n\n1. Read the folder\n2. Sort by date\n\n\`\`\`ts\nconst newest = files.sort((a, b) => b.date - a.date)[0]\n\`\`\`\n`
for (const w of reply.match(/\S+\s*/g)) { delta(w); if (process.env.FAKE_DELAY) await new Promise(r => setTimeout(r, Number(process.env.FAKE_DELAY))) }
say({ type: 'result', is_error: false, result: reply })
