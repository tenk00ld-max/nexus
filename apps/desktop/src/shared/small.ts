import type { Theme } from '@nexus/core'
import type { AccessAsk, Attachment, Message, SendRequest, Settings } from './api.ts'

export interface Rect { left: number; top: number; right: number; bottom: number }
/** An open window of the PC, front to back, in the overlay's own pixels. */
export interface Pane extends Rect { id: string }
/** What the buddy on the desktop knows. */
export interface Desk {
  settings: Pick<Settings, 'language' | 'buddy' | 'person'> & { theme: Theme }
  /** Free to walk around. Otherwise it only comes with news. */
  roam: boolean
  works: { id: string; title: string; since: number; writing: boolean; /** The step it is at. */ step: string | null; tool: string | null }[]
  ask: AccessAsk & { title: string; /** There is more to read before saying yes: only NEXUS shows it all. */ long: boolean } | null; asks: number
  news: { id: number; conversationId: string; title: string; text: string; ok: boolean } | null
}
export interface Shot { /** The last conversation is over. */ fresh: boolean; settings: Settings }
/** Whether a small card can show all of what is asked. */
export const isLong = (a: Pick<AccessAsk, 'what' | 'detail'> & { long?: boolean }) => a.long ?? (!!a.detail || a.what.length > 300 || a.what.split('\n').length > 9)
/** What the two small windows may ask of NEXUS. Nothing else is within their reach. */
export interface SmallApi {
  ready(): Desk | Shot
  /** Desktop: the pointer is on the buddy or its card, so it catches the mouse. */
  over(on: boolean): void
  open(conversationId: string | null): void
  /** Desktop: once or no. A lasting yes is given in NEXUS only. */
  answer(askId: string, yes: boolean): void
  seen(newsId: number): void
  stop(conversationId: string): void
  /** Quick bar */
  quick(): void
  hide(): void
  size(height: number): void
  send(r: Pick<SendRequest, 'conversationId' | 'text' | 'attachments' | 'spoken'>): Promise<{ conversationId: string }>
  messages(conversationId: string): Message[]
  picture(): Promise<Attachment | null>
  transcribe(sound: Float32Array): Promise<string>
}
export const SMALL: (keyof SmallApi)[] = ['ready', 'over', 'open', 'answer', 'seen', 'stop', 'quick', 'hide', 'size', 'send', 'messages', 'picture', 'transcribe']
export type SmallRemote = { [K in keyof SmallApi]: (...a: Parameters<SmallApi[K]>) => Promise<Awaited<ReturnType<SmallApi[K]>>> } & { onDesk(f: (d: Desk) => void): void; onPanes(f: (p: Pane[]) => void): void; onOpen(f: (s: Shot) => void): void }
