import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, dirname, join, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { CLAUDE_MODELS } from '@nexus/core'
import type { PlanUsage, Trace } from '../shared/api.ts'
import { ProviderError, withFiles, type ChatRequest, type Provider } from './provider.ts'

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

/** Claude Code names the tools of a connector after it, with odd characters replaced. */
const toolPrefix = (connector: string) => `mcp__${connector.replace(/[^\w-]/g, '_')}`

const reason = (text: string): ProviderError =>
  /No conversation found/i.test(text) ? new ProviderError('session-lost', text)
  : /log ?in|logged in|authenticat|OAuth|API key/i.test(text) ? new ProviderError('signed-out', text)
  : /limit|quota|credit/i.test(text) ? new ProviderError('limit', text) : new ProviderError('failed', text)

export function claudeCode(o: { path: () => string | null; emptyFolder: string }): Provider {
  // A NEXUS started from inside Claude Code must not look like a nested session.
  const env = () => { const { CLAUDECODE: _, ELECTRON_RUN_AS_NODE: __, ...rest } = process.env; return rest }
  const run = (args: string[]) => new Promise<{ code: number | null; out: string }>((done, fail) => {
    const l = findClaude(o.path()); if (!l) return fail(new ProviderError('missing'))
    const c = spawn(l.command, [...l.prefix, ...args], { cwd: o.emptyFolder, env: env(), windowsHide: true, timeout: 20000 }); let out = ''
    c.stdout.on('data', d => { out += d }); c.stderr.on('data', d => { out += d }); c.on('error', e => fail(new ProviderError('missing', e.message))); c.on('close', code => done({ code, out: out.trim() }))
  })
  return {
    id: 'claude-code',
    async status() {
      const base = { id: 'claude-code' as const, detail: '', version: null }
      try {
        const [v, auth] = await Promise.all([run(['--version']), run(['auth', 'status'])])
        if (v.code) return { ...base, state: 'error', detail: v.out.slice(0, 300) }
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
      const tools = [...(r.folder ? ['Read', 'Glob', 'Grep'] : []), ...(write ? ['Write', 'Edit'] : []), ...(x.skills ? ['Skill'] : [])].join(','), rules = [...(write ? ['Edit(./**)'] : []), ...(x.skills ? ['Skill'] : []), ...connectors].join(',')
      const args = [...l.prefix, '-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--include-partial-messages',
        '--model', r.model, ...(r.effort ? ['--effort', r.effort] : []), '--system-prompt', r.system, '--tools', tools, ...(rules ? ['--allowedTools', rules] : []), ...(x.connectors ? [] : ['--strict-mcp-config']), '--setting-sources', x.skills || x.connectors ? 'user' : '',
        ...(r.session ? [r.session.resume ? '--resume' : '--session-id', r.session.id] : ['--no-session-persistence'])]
      const before = r.history.length ? `<earlier_conversation>\n${r.history.map(t => `<${t.role}>\n${withFiles(t)}\n</${t.role}>`).join('\n')}\n</earlier_conversation>\n\n` : ''
      const content = [...r.message.attachments.filter(a => a.kind === 'image').map(a => ({ type: 'image', source: { type: 'base64', media_type: a.mime, data: a.data } })), { type: 'text', text: before + withFiles(r.message) }]
      return new Promise<void>((done, fail) => {
        if (r.signal.aborted) return done()
        const c = spawn(l.command, args, { cwd: r.folder ?? o.emptyFolder, env: env(), windowsHide: true })
        let err = '', result: { is_error?: boolean; result?: string; errors?: string[] } | null = null, streamed = false, separate = false
        const cwd = r.folder ?? o.emptyFolder, trace: Trace = { program: 'Claude Code', version: null, folder: r.folder ?? null, tools: [], known: [], skills: [], connectors: [], files: [] }, writing = new Map<string, string>(), tell = () => r.onTrace?.(structuredClone(trace))
        const stop = () => { c.kill() }; r.signal.addEventListener('abort', stop, { once: true })
        c.stderr.on('data', d => { err = (err + d).slice(-4000) })
        c.on('error', e => fail(new ProviderError('missing', e.message)))
        c.stdin.on('error', () => {}) // the program may leave before reading; 'close' reports why
        c.stdin.end(JSON.stringify({ type: 'user', message: { role: 'user', content } }) + '\n')
        const lines = createInterface({ input: c.stdout })
        lines.on('line', line => {
          let e: any; try { e = JSON.parse(line) } catch { return }
          if (e.type === 'system' && e.subtype === 'init') {
            const names = (v: unknown) => Array.isArray(v) ? v.filter((n): n is string => typeof n === 'string') : []
            trace.version = typeof e.claude_code_version === 'string' ? e.claude_code_version : null; trace.tools = names(e.tools).filter(t => !t.startsWith('mcp__')); trace.known = x.skills ? names(e.skills) : []
            trace.connectors = (Array.isArray(e.mcp_servers) ? e.mcp_servers : []).flatMap((s: any) => typeof s?.name === 'string' ? [{ name: s.name, state: String(s.status ?? ''), used: false }] : []); return tell()
          }
          if ((e.type === 'assistant' || e.type === 'user') && Array.isArray(e.message?.content)) {
            let news = false
            for (const c of e.message.content) {
              if (c?.type === 'tool_use') {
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
            const t = e.event?.delta; if (e.event?.type === 'content_block_delta' && t?.type === 'text_delta' && t.text) { r.onText((separate ? '\n\n' : '') + t.text); separate = false; streamed = true }
          } else if (e.type === 'result') {
            result = e; const u = e.usage, n = (v: unknown) => typeof v === 'number' ? v : 0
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
        lines.on('close', () => { drained = true; end() }); c.on('close', code => { exit = code; end() })
      })
    }
  }
}

/** Opens a terminal where the person signs in to Claude themselves. NEXUS never sees the sign-in. */
export function connectClaude(chosen: string | null) {
  const l = findClaude(chosen); if (!l) throw new ProviderError('missing')
  if (process.platform !== 'win32') throw new ProviderError('signed-out')
  const line = [l.command, ...l.prefix].map(p => `"${p}"`).join(' ')
  spawn('cmd.exe', ['/d', '/s', '/c', `"start "NEXUS" cmd.exe /s /k "${line} auth login""`], { detached: true, stdio: 'ignore', windowsVerbatimArguments: true }).unref()
}
