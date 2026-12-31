import { randomBytes } from 'node:crypto'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'

export type Content = { type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string }
export interface Tool { name: string; description: string; inputSchema: object; /** Known to Claude from the start. The others are looked up only when needed, and cost nothing until then. */ always?: boolean; run(input: any): Promise<Content[]> }

const HOUR = 3_600_000
/** Tools NEXUS itself gives to Claude, over the protocol Claude Code speaks. Each answer gets a key of its own, worthless once it is over. */
export class Tools {
  private open = new Map<string, Tool[]>()
  private address: Promise<string> | null = null
  private server = createServer((q, s) => void this.answer(q, s).catch(() => { if (!s.headersSent) s.writeHead(400); s.end() }))

  async lend(tools: Tool[]): Promise<{ config: string; key: string; end(): void }> {
    this.address ??= new Promise((ok, no) => { this.server.once('error', no); this.server.listen(0, '127.0.0.1', () => { this.server.unref(); ok(`http://127.0.0.1:${(this.server.address() as AddressInfo).port}/`) }) })
    const url = await this.address, key = randomBytes(24).toString('hex'); this.open.set(key, tools)
    // The key travels in the environment: a command line can be read by other programs.
    return { key, config: JSON.stringify({ mcpServers: { nexus: { type: 'http', url, headers: { Authorization: 'Bearer ${NEXUS_KEY}' }, timeout: HOUR } } }), end: () => { this.open.delete(key) } }
  }
  close() { this.server.close() }

  private async answer(q: IncomingMessage, s: ServerResponse) {
    const tools = this.open.get(/^Bearer (\w+)$/.exec(q.headers.authorization ?? '')?.[1] ?? '')
    if (!tools || q.headers.origin) return void s.writeHead(401).end() // a web page always says where it comes from; Claude Code does not
    if (q.method !== 'POST') return void s.writeHead(405).end()
    let body = ''; for await (const d of q.setEncoding('utf8')) if ((body += d).length > 1e6) return void s.writeHead(413).end()
    const m = JSON.parse(body); if (m.id === undefined) return void s.writeHead(202).end()
    const say = (o: object) => s.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ jsonrpc: '2.0', id: m.id, ...o }))
    if (m.method === 'initialize') return void say({ result: { protocolVersion: String(m.params?.protocolVersion ?? '2025-06-18'), capabilities: { tools: {} }, serverInfo: { name: 'nexus', version: '1' } } })
    if (m.method === 'ping') return void say({ result: {} })
    if (m.method === 'tools/list') return void say({ result: { tools: tools.map(({ name, description, inputSchema, always }) => ({ name, description, inputSchema, ...(always ? { _meta: { 'anthropic/alwaysLoad': true } } : {}) })) } })
    const t = m.method === 'tools/call' && tools.find(t => t.name === m.params?.name); if (!t) return void say({ error: { code: -32601, message: 'unknown' } })
    // The person may take their time to say yes: the answer begins at once and is kept alive, or Claude Code gives up after a minute.
    s.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' }); s.write(': wait\n\n'); const alive = setInterval(() => s.write(': wait\n\n'), 15_000)
    const result = await t.run(m.params.arguments ?? {}).then(content => ({ content }), e => ({ isError: true, content: [{ type: 'text', text: (e as Error).message }] }))
    clearInterval(alive); s.end(`event: message\ndata: ${JSON.stringify({ jsonrpc: '2.0', id: m.id, result })}\n\n`)
  }
}

/** Shown to the person as it moves: NEXUS reads the steps as they go by. */
export const PLAN: Tool = {
  name: 'plan', always: true, description: 'Shows the person the steps of your work and where you are. For work of three steps or more: call it first with every step, then each time one changes. Always send the whole list. Not for a question or a small change.',
  inputSchema: { type: 'object', properties: { steps: { type: 'array', maxItems: 12, items: { type: 'object', properties: { text: { type: 'string', description: 'A few words, in the language of the person' }, state: { type: 'string', enum: ['todo', 'doing', 'done'] } }, required: ['text', 'state'] } } }, required: ['steps'] },
  run: async () => [{ type: 'text', text: 'ok' }]
}
