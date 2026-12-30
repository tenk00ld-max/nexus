import type { Asks, Concise, Engine, Mode, Model, Personality, Priority, ProviderId, Route, Theme } from '@nexus/core'

export interface Attachment { name: string; kind: 'text' | 'image'; mime: string; /** Text, or base64 for a picture. */ data: string }
export interface Message {
  id: string; seq: number; conversationId: string; role: 'user' | 'assistant'; text: string; attachments: Attachment[]
  model: string | null; status: 'done' | 'streaming' | 'stopped' | 'error'; error: string | null; createdAt: number; trace: Trace | null
}
/** What really happened behind an answer, as the program itself reported it. */
export interface Trace {
  program: string; version: string | null; folder: string | null; tools: string[]
  /** Skills Claude could use, and those it did use. */
  known: string[]; skills: string[]
  connectors: { name: string; state: string; used: boolean }[]
  /** Files it wrote or received. */
  files: string[]
  /** Tokens the answer took: new ones read, ones read again from the cache (ten times cheaper or more), written. */
  spent?: { read: number; cached: number; written: number }
}
/** A subject the person sorts conversations under. */
export interface Category { id: string; name: string; color: string }
export interface Conversation { id: string; title: string; projectId: string | null; categoryId: string | null; pinned: boolean; updatedAt: number }
export interface Project { id: string; name: string; notes: string; folder: string | null; /** Lets Claude Code read the folder. */ canRead: boolean; /** Lets it also create and change files there, nowhere else. */ canWrite: boolean; createdAt: number }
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
  promptOp: { mode: Mode; engine: Engine | 'ollama' | 'claude'; localModel: string | null }
  integrations: Record<ProviderId, boolean>
  ollamaUrl: string
  claudePath: string | null
  /** Claude plan shown next to the name. `auto` shows what Claude Code reports. */
  plan: 'auto' | 'none' | 'Free' | 'Pro' | 'Max' | 'Ultra'
  buddy: { enabled: boolean; /** Minecraft account the skin came from. */ player: string; /** PNG as a data URL, null for the NEXUS suit. */ skin: string | null; height: number; sleepAfter: number; /** Says a line now and then. */ talks: boolean }
  checkUpdates: boolean
  /** Shorter answers that keep everything useful. */
  concise: Concise
  /** Whether Claude asks for what it is missing before it works. */
  asks: Asks
  /** What Claude Code may bring from the person's own set-up. A connector works only once it is allowed by name. */
  claude: { skills: boolean; connectors: boolean; allowed: string[] }
}
/** What a version added, shown once after the update. */
export interface News { version: string; items: [en: string, fr: string][] }
export interface UpdateState { state: 'unset' | 'idle' | 'checking' | 'current' | 'available' | 'downloading' | 'ready' | 'error'; version: string | null; percent: number; detail: string }
export type ProviderState = 'off' | 'ready' | 'missing' | 'signed-out' | 'error'
export interface ProviderStatus { id: ProviderId; state: ProviderState; detail: string; version: string | null; /** Plan reported by Claude Code, if any. */ plan?: string | null }
/** Share of the Claude plan already used, as Claude Code reports it. */
export interface PlanUsage { window: string; used: number; resetsAt: number }

export type ChatEvent =
  | { type: 'message'; message: Message }
  | { type: 'delta'; conversationId: string; messageId: string; text: string }
  | { type: 'conversation'; conversation: Conversation }
  | { type: 'trace'; conversationId: string; messageId: string; trace: Trace }
  | { type: 'usage'; usage: PlanUsage[] }
  /** The list changed as a whole: earlier Claude Code conversations were brought in. */
  | { type: 'conversations' }
  | { type: 'update'; update: UpdateState }

export interface SendRequest { conversationId: string | null; projectId: string | null; text: string; attachments: Attachment[]; model: string | null }

export interface NexusApi {
  settings(): Settings
  saveSettings(patch: Partial<Omit<Settings, 'claudePath'>>): Settings
  pickClaude(): Promise<Settings>
  /** Opens an interactive terminal for the person's own Claude Code sign-in. */
  connectClaude(): Promise<void>
  forgetClaude(): Settings
  status(): Promise<ProviderStatus[]>
  models(): Promise<Model[]>
  conversations(): Conversation[]
  categories(): Category[]
  saveCategory(c: { id?: string; name: string; color: string }): Category
  deleteCategory(id: string): void
  /** Asks for a folder to work in and returns the project that stands for it. */
  pickWorkFolder(): Promise<Project | null>
  searchConversations(text: string): string[]
  messages(conversationId: string): Message[]
  editConversation(id: string, patch: Partial<Pick<Conversation, 'title' | 'projectId' | 'categoryId' | 'pinned'>>): Conversation
  deleteConversation(id: string): void
  send(r: SendRequest): Promise<{ conversationId: string }>
  retry(conversationId: string, model: string | null): Promise<void>
  stop(conversationId: string): void
  previewRoute(text: string, model: string | null, hasImages: boolean): Promise<Route | null>
  routes(): RouteRecord[]
  clearRoutes(): void
  optimizeLocally(text: string, mode: Mode): Promise<string>
  /** Prompt OP by the lightest Claude, which reads the last messages to know what is meant. */
  optimizeWithClaude(text: string, mode: Mode, conversationId: string | null, projectId: string | null): Promise<string>
  /** Opens Crystal SMP: its site when it answers on this PC, otherwise its Discord. */
  openCrystal(): Promise<void>
  projects(): Project[]
  saveProject(p: { id?: string; name: string; notes: string; canRead: boolean; canWrite: boolean }): Project
  pickProjectFolder(id: string): Promise<Project>
  forgetProjectFolder(id: string): Project
  deleteProject(id: string): void
  exportTheme(t: Theme): Promise<boolean>
  importTheme(): Promise<Theme | null>
  exportData(): Promise<boolean>
  eraseData(): Promise<boolean>
  /** Files are named by answer and position, so the window can never ask for another one. */
  fileData(messageId: string, index: number): Promise<string | null>
  openFile(messageId: string, index: number): Promise<void>
  showFile(messageId: string, index: number): void
  openPage(html: string): Promise<void>
  saveText(name: string, text: string): Promise<boolean>
  news(): News[]
  newsSeen(): void
  fetchSkin(player: string): Promise<string>
  updateState(): UpdateState
  checkForUpdate(): Promise<void>
  installUpdate(): Promise<void>
  about(): { version: string; dataFolder: string }
}
export const METHODS: (keyof NexusApi)[] = ['settings', 'saveSettings', 'pickClaude', 'connectClaude', 'forgetClaude', 'status', 'models', 'conversations', 'categories', 'saveCategory', 'deleteCategory', 'pickWorkFolder', 'searchConversations', 'messages', 'editConversation', 'deleteConversation', 'send', 'retry', 'stop', 'previewRoute', 'routes', 'clearRoutes', 'optimizeLocally', 'optimizeWithClaude', 'openCrystal', 'projects', 'saveProject', 'pickProjectFolder', 'forgetProjectFolder', 'deleteProject', 'exportTheme', 'importTheme', 'exportData', 'eraseData', 'fileData', 'openFile', 'showFile', 'openPage', 'saveText', 'news', 'newsSeen', 'fetchSkin', 'updateState', 'checkForUpdate', 'installUpdate', 'about']
/** The same methods seen from the window: every call is asynchronous. */
export type RemoteApi = { [K in keyof NexusApi]: (...a: Parameters<NexusApi[K]>) => Promise<Awaited<ReturnType<NexusApi[K]>>> } & { onEvent(f: (e: ChatEvent) => void): () => void }
