import type { Effort, Model, ProviderId } from '@nexus/core'
import type { Access, Attachment, PlanUsage, ProviderStatus, Settings, Trace } from '../shared/api.ts'

export interface Turn { role: 'user' | 'assistant'; text: string; attachments: Attachment[] }
export interface ChatRequest {
  model: string; system: string
  /** Everything said before `message`. A provider that keeps its own session only gets what it has not seen. */
  history: Turn[]; message: Turn
  session?: { id: string; resume: boolean }
  /** Folder the person opened to this conversation. Reading only, unless `write`. */
  folder?: string | null; write?: boolean
  extras?: Settings['claude']
  effort?: Effort
  web?: boolean
  /** Gives a way to hand over a message while the answer is being written. `say` returns false once it is too late; `read` tells which were taken in. */
  hear?(say: (m: Turn) => boolean, open: boolean): void
  read?(said: string): void
  /** Asks the person. Without it, Claude has no way to act on this PC beyond the open folder. */
  permit?(a: Access, gone: AbortSignal): Promise<boolean>
  /** Tools NEXUS lends for this answer. */
  tools?: { config: string; key: string }
  /** Folder of its own notes, open without asking. `index` is given when a session begins. */
  notes?: { dir: string; index: string }
  signal: AbortSignal
  onText(delta: string): void
  onUsage?(u: PlanUsage[]): void
  onTrace?(t: Trace): void
}
export interface Provider {
  id: ProviderId
  status(): Promise<ProviderStatus>
  models(): Promise<Model[]>
  chat(r: ChatRequest): Promise<void>
}
/** `code` is shown to the person in their language; `detail` is what the provider said. */
export class ProviderError extends Error { constructor(public code: 'missing' | 'signed-out' | 'session-lost' | 'unreachable' | 'limit' | 'failed', public detail = '') { super(`${code}:${detail}`) } }

/** A message with its text files written out, for models that only take text. */
export const withFiles = (t: Turn) => [...t.attachments.filter(a => a.kind === 'text').map(a => `<file name="${a.name.replace(/["<>]/g, '')}">\n${a.data}\n</file>`), t.text].join('\n\n')
