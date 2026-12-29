import type { Engine, Mode, Model, Personality, Priority, ProviderId, Route, Theme } from '@nexus/core'

export interface Attachment { name: string; kind: 'text' | 'image'; mime: string; /** Text, or base64 for a picture. */ data: string }
export interface Message {
  id: string; seq: number; conversationId: string; role: 'user' | 'assistant'; text: string; attachments: Attachment[]
  model: string | null; status: 'done' | 'streaming' | 'stopped' | 'error'; error: string | null; createdAt: number
}
export interface Conversation { id: string; title: string; projectId: string | null; pinned: boolean; updatedAt: number }
export interface Project { id: string; name: string; notes: string; folder: string | null; /** Lets Claude Code read (never change) the folder. */ canRead: boolean; createdAt: number }
export interface RouteRecord { id: number; at: number; conversationId: string; modelId: string; how: Route['how']; task: string; complexity: number; reasons: string[] }

export interface Settings {
  language: 'fr' | 'en'
  theme: Theme
  themes: Theme[]
  person: { name: string; photo: string | null }
  personalities: Personality[]
  personalityId: string
  router: { enabled: boolean; priority: Priority; blocked: string[]; fallback: string | null }
  modelEdits: Record<string, Partial<Pick<Model, 'quality' | 'speed' | 'cost'>>>
  promptOp: { mode: Mode; engine: Engine | 'ollama'; localModel: string | null }
  integrations: Record<ProviderId, boolean>
  ollamaUrl: string
  claudePath: string | null
  /** Claude plan shown next to the name. `auto` shows what Claude Code reports. */
  plan: 'auto' | 'none' | 'Free' | 'Pro' | 'Max' | 'Ultra'
  buddy: { enabled: boolean; /** Minecraft account the skin came from. */ player: string; /** PNG as a data URL, null for the NEXUS suit. */ skin: string | null; height: number; sleepAfter: number }
  checkUpdates: boolean
}
export interface UpdateState { state: 'unset' | 'idle' | 'checking' | 'current' | 'available' | 'downloading' | 'ready' | 'error'; version: string | null; percent: number; detail: string }
export type ProviderState = 'off' | 'ready' | 'missing' | 'signed-out' | 'error'
export interface ProviderStatus { id: ProviderId; state: ProviderState; detail: string; version: string | null; /** Plan reported by Claude Code, if any. */ plan?: string | null }
/** Share of the Claude plan already used, as Claude Code reports it. */
export interface PlanUsage { window: string; used: number; resetsAt: number }

export type ChatEvent =
  | { type: 'message'; message: Message }
  | { type: 'delta'; conversationId: string; messageId: string; text: string }
  | { type: 'conversation'; conversation: Conversation }
  | { type: 'usage'; usage: PlanUsage[] }
  | { type: 'update'; update: UpdateState }

export interface SendRequest { conversationId: string | null; projectId: string | null; text: string; attachments: Attachment[]; model: string | null }

export interface NexusApi {
  settings(): Settings
  saveSettings(patch: Partial<Omit<Settings, 'claudePath'>>): Settings
  pickClaude(): Promise<Settings>
  forgetClaude(): Settings
  status(): Promise<ProviderStatus[]>
  models(): Promise<Model[]>
  conversations(): Conversation[]
  searchConversations(text: string): string[]
  messages(conversationId: string): Message[]
  editConversation(id: string, patch: Partial<Pick<Conversation, 'title' | 'projectId' | 'pinned'>>): Conversation
  deleteConversation(id: string): void
  send(r: SendRequest): Promise<{ conversationId: string }>
  retry(conversationId: string, model: string | null): Promise<void>
  stop(conversationId: string): void
  previewRoute(text: string, model: string | null, hasImages: boolean): Promise<Route | null>
  routes(): RouteRecord[]
  clearRoutes(): void
  optimizeLocally(text: string, mode: Mode): Promise<string>
  projects(): Project[]
  saveProject(p: { id?: string; name: string; notes: string; canRead: boolean }): Project
  pickProjectFolder(id: string): Promise<Project>
  forgetProjectFolder(id: string): Project
  deleteProject(id: string): void
  exportTheme(t: Theme): Promise<boolean>
  importTheme(): Promise<Theme | null>
  exportData(): Promise<boolean>
  eraseData(): Promise<boolean>
  fetchSkin(player: string): Promise<string>
  updateState(): UpdateState
  checkForUpdate(): Promise<void>
  installUpdate(): Promise<void>
  about(): { version: string; dataFolder: string }
}
export const METHODS: (keyof NexusApi)[] = ['settings', 'saveSettings', 'pickClaude', 'forgetClaude', 'status', 'models', 'conversations', 'searchConversations', 'messages', 'editConversation', 'deleteConversation', 'send', 'retry', 'stop', 'previewRoute', 'routes', 'clearRoutes', 'optimizeLocally', 'projects', 'saveProject', 'pickProjectFolder', 'forgetProjectFolder', 'deleteProject', 'exportTheme', 'importTheme', 'exportData', 'eraseData', 'fetchSkin', 'updateState', 'checkForUpdate', 'installUpdate', 'about']
/** The same methods seen from the window: every call is asynchronous. */
export type RemoteApi = { [K in keyof NexusApi]: (...a: Parameters<NexusApi[K]>) => Promise<Awaited<ReturnType<NexusApi[K]>>> } & { onEvent(f: (e: ChatEvent) => void): () => void }
