import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { homedir, version } from 'node:os'
import { delimiter, dirname, join, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { CLAUDE_MODELS } from '@nexus/core'
import type { PlanUsage, Trace } from '../shared/api.ts'
import { accessOf, accessRule } from './access.ts'
import { isNote } from './memory.ts'
import { ProviderError, withFiles, type ChatRequest, type Provider, type Turn } from './provider.ts'

export interface Launcher { command: string; prefix: string[] }
/**
 * Finds the person's own Claude Code. On Windows an npm install puts a .cmd file on the PATH; running one
 * needs a shell, where a prompt could be read as a command, so the program behind it is started instead.
 */
export function findClaude(chosen: string | null, env = process.env, exists = existsSync, windows = process.platform === 'win32', home = homedir()): Launcher | null {
  const behindNpm = (dir: string): Launcher | null => {
    const pkg = join(dir, 'node_modules', '@anthropic-ai', 'claude-code')
    if (exists(join(pkg, 'bin', 'claude.exe'))) return { command: join(pkg, 'bin', 'claude.exe'), prefix: [] }
    return exists(join(pkg, 'cli.js')) ? { command: 'node.exe', prefix: [join(pkg, 'cli.js')] } : null
  }
  if (chosen) return !exists(chosen) ? null : /\.(cmd|bat|ps1)$/i.test(chosen) ? behindNpm(dirname(chosen)) : { command: chosen, prefix: [] }
  const path = (env.PATH ?? env.Path ?? '').split(windows ? ';' : delimiter).filter(Boolean)
  for (const dir of [...path, join(home, '.local', 'bin'), ...(windows && env.APPDATA ? [join(env.APPDATA, 'npm')] : [])]) {
    const file = join(dir, windows ? 'claude.exe' : 'claude'); if (exists(file)) return { command: file, prefix: [] }
    if (windows && exists(join(dir, 'claude.cmd'))) { const l = behindNpm(dir); if (l) return l }
  }
  return null
}

/** One terminal is enough: describing a second one to Claude costs 4,000 tokens in every conversation. Without Git for Windows, both stay. */
export const terminals = (env = process.env, exists = existsSync, windows = process.platform === 'win32') =>
  !windows || [env.CLAUDE_CODE_GIT_BASH_PATH, ...[env.ProgramFiles, env.LOCALAPPDATA && join(env.LOCALAPPDATA, 'Programs')].map(d => d && join(d, 'Git', 'bin', 'bash.exe'))].some(f => f && exists(f)) ? ['Bash'] : ['Bash', 'PowerShell']

/** Claude Code names the tools of a connector after it, with odd characters replaced. */
const toolPrefix = (connector: string) => `mcp__${connector.replace(/[^\w-]/g, '_')}`

const reason = (text: string): ProviderError =>
  /No conversation found/i.test(text) ? new ProviderError('session-lost', text)
  : /log ?in|logged in|authenticat|OAuth|API key/i.test(text) ? new ProviderError('signed-out', text)
  : /limit|quota|credit/i.test(text) ? new ProviderError('limit', text) : new ProviderError('failed', text)

// A NEXUS started from inside Claude Code must not look like a nested session.
const env = () => { const { CLAUDECODE: _, ELECTRON_RUN_AS_NODE: __, ...rest } = process.env; return rest }
/** Runs one of Claude Code's own commands, without any shell, and gives back what it wrote. */
export const runClaude = (chosen: string | null, cwd: string, args: string[], timeout = 20000) => new Promise<{ code: number | null; out: string; err: string }>((done, fail) => {
  const l = findClaude(chosen); if (!l) return fail(new ProviderError('missing'))
  const c = spawn(l.command, [...l.prefix, ...args], { cwd, env: env(), windowsHide: true, timeout, stdio: ['ignore', 'pipe', 'pipe'] }); let out = '', err = ''
  c.stdout.setEncoding('utf8').on('data', d => { out += d }); c.stderr.setEncoding('utf8').on('data', d => { err += d }); c.on('error', e => fail(new ProviderError('missing', e.message))); c.on('close', code => done({ code, out: out.trim(), err: err.trim() }))
})
const WAIT = 30 * 60_000
/** What a tool was used on, in a few words. */
const target = (name: string, i: any): string => { const v = name === 'Bash' || name === 'PowerShell' ? i?.command : name === 'WebSearch' ? i?.query : name === 'WebFetch' ? i?.url : name === 'Skill' ? i?.skill ?? i?.command : name === 'Agent' || name === 'Task' ? i?.description : name === 'mcp__nexus__browser_open' ? i?.url : name === 'mcp__nexus__browser_act' ? i?.text ?? i?.action : name === 'mcp__nexus__remember' ? i?.title : /__emerald_/.test(name) ? i?.titre ?? i?.requete ?? i?.etoiles?.[0] : i?.file_path ? String(i.file_path).split(/[\\/]/).at(-1) : i?.pattern; return typeof v === 'string' ? v.slice(0, 200) : '' }

export function claudeCode(o: { path: () => string | null; emptyFolder: string; /** Where pictures of windows go. */ look?: string }): Provider {
  const run = (args: string[]) => runClaude(o.path(), o.emptyFolder, args)
  return {
    id: 'claude-code',
    async status() {
      const base = { id: 'claude-code' as const, detail: '', version: null }
      try {
        const [v, auth] = await Promise.all([run(['--version']), run(['auth', 'status'])])
        if (v.code) return { ...base, state: 'error', detail: (v.err || v.out).slice(0, 300) }
        const version = /[\d.]+/.exec(v.out)?.[0] ?? null
        // Older versions have no such command: then the first message tells.
        const plan = /"subscriptionType":\s*"([A-Za-z0-9 _-]{1,30})"/.exec(auth.out)?.[1] ?? null
        return { ...base, version, plan, state: /"loggedIn":\s*false/.test(auth.out) ? 'signed-out' : 'ready' }
      } catch (e) { return { ...base, state: 'missing', detail: e instanceof ProviderError ? e.detail : String(e) } }
    },
    models: async () => CLAUDE_MODELS,
    chat(r: ChatRequest) {
      const l = findClaude(o.path()); if (!l) return Promise.reject(new ProviderError('missing'))
      // Reading and writing stay inside the folder: Claude Code refuses any other path unless a rule allows it, and none does.
      const write = !!r.folder && !!r.write, x = r.extras ?? { skills: false, connectors: false, allowed: [] }, connectors = x.connectors ? x.allowed.map(toolPrefix) : []
      const web = !r.web ? [] : r.permit || r.folder || connectors.length ? ['WebSearch'] : ['WebSearch', 'WebFetch'] // an opened page could tell it to send files or a connector's data away in an address
      const look = r.permit && process.platform === 'win32' && o.look || null
      const local = r.permit ? ['Read', 'Glob', 'Grep', 'Write', 'Edit', ...terminals(), 'Agent', 'TaskStop', ...(r.web ? ['WebFetch'] : [])] : []
      const tools = [...new Set([...(r.folder ? ['Read', 'Glob', 'Grep'] : []), ...(write ? ['Write', 'Edit'] : []), ...(x.skills ? ['Skill'] : []), ...(x.connectors || r.tools ? ['ToolSearch'] : []), ...web, ...local])].join(','), rules = [...web, ...(write ? ['Edit(./**)'] : []), ...(x.skills ? ['Skill'] : []), ...connectors, ...(r.tools ? ['mcp__nexus'] : [])].join(',')
      const args = [...l.prefix, '-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--include-partial-messages',
        '--model', r.model, ...(r.effort ? ['--effort', r.effort] : []), '--system-prompt', r.system + (r.permit ? accessRule({ system: process.platform === 'win32' ? version() : process.platform, home: homedir(), folder: r.folder ?? null, look: look && join(look, 'look.ps1') }) : ''), '--tools', tools, ...(rules ? ['--allowedTools', rules] : []), '--settings', JSON.stringify({ showThinkingSummaries: true, ...(r.permit ? { permissions: { ask: ['Bash', 'PowerShell', 'WebFetch'] } } : {}) }), // asked every time, even if the person's own Claude Code settings allow it
        ...(r.hear ? ['--replay-user-messages'] : []), ...(r.tools ? ['--mcp-config', r.tools.config] : []), ...(r.permit ? ['--permission-mode', 'default', '--permission-prompt-tool', 'stdio', ...(look ? ['--add-dir', look] : [])] : []), ...(x.connectors ? [] : ['--strict-mcp-config']), '--setting-sources', x.skills || x.connectors ? 'user' : '',
        ...(r.session ? [r.session.resume ? '--resume' : '--session-id', r.session.id] : ['--no-session-persistence'])]
      const before = (r.notes && !r.session?.resume ? `<your_notes>\n${r.notes.index || 'None yet.'}\n</your_notes>\n\n` : '') + (r.history.length ? `<earlier_conversation>\n${r.history.map(t => `<${t.role}>\n${withFiles(t)}\n</${t.role}>`).join('\n')}\n</earlier_conversation>\n\n` : '')
      const files = (m: Turn) => [...m.attachments.filter(a => a.kind === 'image').map(a => ({ type: 'image', source: { type: 'base64', media_type: a.mime, data: a.data } })), ...m.attachments.filter(a => a.kind === 'pdf').map(a => ({ type: 'document', title: a.name, source: { type: 'base64', media_type: a.mime, data: a.data } }))], content = [...files(r.message), { type: 'text', text: before + withFiles(r.message) }]
      return new Promise<void>((done, fail) => {
        if (r.signal.aborted) return done()
        const c = spawn(l.command, args, { cwd: r.folder ?? o.emptyFolder, env: { ...env(), ...(r.tools ? { NEXUS_KEY: r.tools.key } : {}) }, windowsHide: true })
        let err = '', result: { is_error?: boolean; result?: string; errors?: string[] } | null = null, streamed = false, separate = false, told = 0
        const cwd = r.folder ?? o.emptyFolder, trace: Trace = { program: 'Claude Code', version: null, folder: r.folder ?? null, tools: [], known: [], skills: [], connectors: [], files: [] }, writing = new Map<string, string>(), tell = () => r.onTrace?.(structuredClone(trace))
        const stop = () => { if (r.permit && process.platform === 'win32' && c.pid) spawn('taskkill', ['/pid', String(c.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }).on('error', () => c.kill()); else c.kill() }, asking = new Map<string, AbortController>() // a command it started goes with it
        const say = (o: unknown) => { if (c.stdin.writable) c.stdin.write(JSON.stringify(o) + '\n') }
        const decide = async (id: string, q: any) => {
          const a = q?.subtype === 'can_use_tool' ? accessOf(String(q.tool_name), q.input) : null, gone = new AbortController(); asking.set(id, gone)
          const yes = q?.subtype === 'can_use_tool' && !!r.notes && isNote(r.notes.dir, String(q.tool_name), q.input) || !!a && await r.permit!(a, gone.signal); asking.delete(id)
          say({ type: 'control_response', response: { subtype: 'success', request_id: id, response: yes ? { behavior: 'allow', updatedInput: q.input } : { behavior: 'deny', message: a ? 'The person said no.' : 'Not allowed in NEXUS.' } } })
        }
        r.signal.addEventListener('abort', stop, { once: true })
        c.stderr.on('data', d => { err = (err + d).slice(-4000) })
        c.on('error', e => fail(new ProviderError('missing', e.message)))
        c.stdin.on('error', () => {}) // the program may leave before reading; 'close' reports why
        say({ type: 'user', message: { role: 'user', content } }); if (!r.permit && !r.hear) c.stdin.end() // left open, it carries the answers to its requests and what the person adds
        const over = () => { if (!later.length) { open = false; c.stdin.end() } leave = setTimeout(() => { if (exit === undefined) stop() }, 8000); leave.unref() } // nothing it left running may hold the answer back
        let idle = false; const later: string[] = []; let begun = false, open = true, leave: NodeJS.Timeout | undefined
        r.hear?.(m => { if (!open || !c.stdin.writable) return false; later.push(m.text); say({ type: 'user', message: { role: 'user', content: [...files(m), { type: 'text', text: withFiles(m) }] } }); return true }, true)
        const lines = createInterface({ input: c.stdout })
        lines.on('line', line => {
          let e: any; try { e = JSON.parse(line) } catch { return }
          if (e.type === 'user' && e.isReplay) { // said again by the program at the moment Claude reads it
            clearTimeout(leave); if (!begun) { begun = true; return }
            const said = (Array.isArray(e.message?.content) ? e.message.content : [{ text: e.message?.content }]).map((x: any) => typeof x?.text === 'string' ? x.text : '').join('\n'), left = later.filter(t => !said.includes(t))
            if (left.length === later.length) return
            later.splice(0, later.length, ...left); r.read?.(said); trace.steps = []; trace.files = []; trace.skills = []; delete trace.thought; delete trace.spent; delete trace.plan; separate = false; return tell()
          }
          if (e.type === 'control_request' && r.permit) return void decide(String(e.request_id), e.request)
          if (e.type === 'control_cancel_request') return asking.get(String(e.request_id))?.abort()
          if (idle && (e.type === 'assistant' || e.type === 'stream_event')) { idle = false; clearTimeout(leave) } // called back by something that ended
          if (e.type === 'system' && e.subtype === 'background_tasks_changed' && r.permit) {
            trace.jobs = (Array.isArray(e.tasks) ? e.tasks : []).map((t: any) => String(t?.description ?? '').slice(0, 160)); tell()
            if (idle && open && !trace.jobs!.length) { clearTimeout(leave); leave = setTimeout(over, 20_000); leave.unref() } return // it normally speaks again by itself
          }
          if (e.type === 'system' && e.subtype === 'init') {
            const names = (v: unknown) => Array.isArray(v) ? v.filter((n): n is string => typeof n === 'string') : []
            trace.version = typeof e.claude_code_version === 'string' ? e.claude_code_version : null; trace.tools = names(e.tools).filter(t => !t.startsWith('mcp__')); trace.known = x.skills ? names(e.skills) : []
            trace.connectors = (Array.isArray(e.mcp_servers) ? e.mcp_servers : []).flatMap((s: any) => typeof s?.name === 'string' && s.name !== 'nexus' ? [{ name: s.name, state: String(s.status ?? ''), used: false }] : []); return tell()
          }
          if ((e.type === 'assistant' || e.type === 'user') && Array.isArray(e.message?.content)) {
            let news = false
            for (const c of e.message.content) {
              if (c?.type === 'tool_use' && c.name === 'mcp__nexus__plan') {
                if (!e.parent_tool_use_id && Array.isArray(c.input?.steps)) { trace.plan = c.input.steps.slice(0, 12).flatMap((s: any) => typeof s?.text === 'string' ? [{ text: s.text.slice(0, 160), state: ['doing', 'done'].includes(s.state) ? s.state : 'todo' }] : []); news = true }
              } else if (c?.type === 'tool_use') {
                if (!e.parent_tool_use_id && c.name !== 'ToolSearch' && (trace.steps ??= []).length < 80) { trace.steps.push({ tool: String(c.name).replace(/^mcp__(.+?)__/, '$1: ').slice(0, 120), what: target(c.name, c.input) }); news = true }
                const server = trace.connectors.find(s => String(c.name).startsWith(`${toolPrefix(s.name)}__`)); if (server && !server.used) news = server.used = true
                const skill = c.name === 'Skill' && (c.input?.skill ?? c.input?.command); if (typeof skill === 'string' && !trace.skills.includes(skill)) { trace.skills.push(skill); news = true }
                if ((c.name === 'Write' || c.name === 'Edit') && typeof c.input?.file_path === 'string') writing.set(c.id, resolve(cwd, c.input.file_path))
              } else if (c?.type === 'tool_result' && !c.is_error) {
                const file = writing.get(c.tool_use_id), add = (f: string) => { if (!trace.files.includes(f)) { trace.files.push(f); news = true } }; if (file) add(file)
                // Pictures sent back by a connector exist nowhere else, so they are kept.
                else for (const i of Array.isArray(c.content) ? c.content : []) if (i?.type === 'image' && i.source?.type === 'base64' && /^image\/(png|jpeg|webp|gif)$/.test(i.source.media_type) && trace.connectors.some(s => s.used)) { const at = join(o.emptyFolder, 'received'), f = join(at, `${randomUUID()}.${i.source.media_type.slice(6)}`); mkdirSync(at, { recursive: true }); writeFileSync(f, Buffer.from(i.source.data, 'base64')); add(f) }
              }
            }
            if (news) tell(); return
          }
          if (e.type === 'stream_event' && !e.parent_tool_use_id) {
            if (e.event?.type === 'content_block_start' && e.event.content_block?.type === 'text' && streamed) separate = true
            if (e.event?.type === 'content_block_start' && e.event.content_block?.type === 'thinking' && trace.thought) trace.thought += '\n\n'
            const t = e.event?.delta; if (t?.type === 'thinking_delta' && t.thinking && (trace.thought ?? '').length < 30_000) { trace.thought = (trace.thought ?? '') + t.thinking; if (Date.now() - told > 400) { told = Date.now(); tell() } }
            if (e.event?.type === 'content_block_delta' && t?.type === 'text_delta' && t.text) { r.onText((separate ? '\n\n' : '') + t.text); separate = false; streamed = true }
          } else if (e.type === 'result') {
            result = e; idle = true; clearTimeout(leave)
            // What runs in the background is waited for, and Claude goes on when it ends. Not for ever: a server never ends.
            if (trace.jobs?.length && !e.is_error) { leave = setTimeout(stop, WAIT); leave.unref() } else over()
            if (trace.thought) tell(); const u = e.usage, n = (v: unknown) => typeof v === 'number' ? v : 0
            if (u && n(u.input_tokens) + n(u.output_tokens)) { trace.spent = { read: n(u.input_tokens) + n(u.cache_creation_input_tokens), cached: n(u.cache_read_input_tokens), written: n(u.output_tokens) }; tell() }
          }
          else if (e.type === 'rate_limit_event' && r.onUsage) {
            const w = e.rate_limit_info?.unifiedWindows, usage: PlanUsage[] = Object.entries(w ?? {}).flatMap(([window, x]: [string, any]) => typeof x?.utilization === 'number' ? [{ window, used: x.utilization, resetsAt: (x.resetsAt ?? 0) * 1000 }] : [])
            if (usage.length) r.onUsage(usage)
          }
        })
        let exit: number | null | undefined, drained = false
        const end = () => {
          if (exit === undefined || !drained) return
          r.signal.removeEventListener('abort', stop)
          if (r.signal.aborted) return done()
          if (result && !result.is_error) { if (!streamed && result.result) r.onText(result.result); return done() }
          fail(reason([err.trim(), ...(result?.errors ?? []), result?.result ?? ''].filter(Boolean).join('\n').slice(0, 1200) || `exit ${exit}`))
        }
        lines.on('close', () => { drained = true; end() }); c.on('close', code => { exit = code; open = false; clearTimeout(leave); r.hear?.(() => false, false); for (const g of asking.values()) g.abort(); end() })
      })
    }
  }
}

/** Opens a terminal where the person signs in themselves, to Claude or to one of its connectors. NEXUS never sees the sign-in. */
export function connectClaude(chosen: string | null, connector?: string) {
  if (connector !== undefined && !/^[\w][\w .:-]{0,80}$/.test(connector)) throw new Error('invalid:connector') // it goes through a shell
  const l = findClaude(chosen); if (!l) throw new ProviderError('missing')
  if (process.platform !== 'win32') throw new ProviderError('signed-out')
  const line = [l.command, ...l.prefix].map(p => `"${p}"`).join(' ')
  spawn('cmd.exe', ['/d', '/s', '/c', `"start "NEXUS" cmd.exe /s /k "${line} ${connector === undefined ? 'auth login' : `mcp login "${connector}"`}""`], { detached: true, stdio: 'ignore', windowsVerbatimArguments: true }).unref()
}
