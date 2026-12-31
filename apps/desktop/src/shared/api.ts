import type { Month, Progress, Wears, Asks, Concise, Effort, Engine, Mode, Model, Personality, Priority, ProviderId, Route, Split, Theme } from '@nexus/core'

export interface Attachment { name: string; kind: 'text' | 'image' | 'pdf'; mime: string; /** Text, or base64 for a picture or a PDF. */ data: string }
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
  /** What it did, in order: the tool, and what it was used on. */
  steps?: { tool: string; what: string }[]
  /** The steps it set itself. */
  plan?: { text: string; state: 'todo' | 'doing' | 'done' }[]
  /** What still runs in the background. */
  jobs?: string[]
  /** Its thinking, as summed up by Claude itself. */
  thought?: string
  /** Tokens the answer took: new ones read, ones read again from the cache (ten times cheaper or more), written. */
  spent?: { read: number; cached: number; written: number }
}
/** Something Claude wants to do on this PC and may not do alone. */
export interface Access { kind: 'run' | 'read' | 'write' | 'page' | 'act'; /** The command, path or address, whole. */ what: string; /** In Claude's own words. */ why: string; /** What would be written. */ detail: string }
export interface AccessAsk extends Access { id: string; conversationId: string }
/** `always` lasts for this conversation, until NEXUS closes, and for this kind of action only. */
export type AccessAnswer = 'once' | 'always' | 'no'
/** A subject the person sorts conversations under. */
export interface Category { id: string; name: string; color: string }
export interface Conversation { id: string; title: string; projectId: string | null; categoryId: string | null; pinned: boolean; updatedAt: number; /** Never listed, and gone as soon as it is left. */ temporary: boolean }
export interface Project { id: string; name: string; notes: string; folder: string | null; /** Lets Claude Code read the folder. */ canRead: boolean; /** Lets it also create and change files there, nowhere else. */ canWrite: boolean; createdAt: number }
export interface RouteRecord { id: number; at: number; conversationId: string; modelId: string; how: Route['how']; task: string; complexity: number; reasons: string[] }

export const QUICK = ['Control+Alt+N', 'Control+Shift+Space', 'Alt+Shift+N', 'F9', ''] as const
/** A month, with the names of the projects and conversations that still exist. */
export type MonthReport = Month & { names: Record<string, string> }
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
  buddy: { enabled: boolean; /** Minecraft account the skin came from. */ player: string; /** PNG as a data URL, null for the NEXUS suit. */ skin: string | null; height: number; sleepAfter: number; /** Says a line now and then. */ talks: boolean; /** Goes out on the desktop when NEXUS is not in front. */ desktop: boolean; /** Comes to say that a task is done, or that Claude needs a yes. */ tells: boolean; wears: Wears }
  /** Keys that open the quick bar from anywhere. Empty: none. */
  quick: (typeof QUICK)[number]
  checkUpdates: boolean
  /** Shorter answers that keep everything useful. */
  concise: Concise
  /** Whether Claude asks for what it is missing before it works. */
  asks: Asks
  /** How hard Claude thinks. `auto` leaves it to Claude Code. */
  effort: Effort | 'auto'
  /** What happens to a task that has nothing to do with the conversation. */
  split: Split
  /** Lets Claude search the web. With a folder open it may search, but not open pages: a page could otherwise make it send files away. */
  web: boolean
  /** Lets Claude ask to run commands, and to open files and pages, on this PC. Nothing runs without a yes. */
  access: boolean
  /** Lets Claude keep notes from one conversation to the next. */
  memory: boolean
  /** What Claude Code may bring from the person's own set-up. A connector works only once it is allowed by name. */
  claude: { skills: boolean; connectors: boolean; allowed: string[] }
}
/** A bundle of skills, commands or connectors for Claude Code. */
export interface Plugin { id: string; name: string; description: string; from: string; installs: number; link: string | null; installed: boolean; enabled: boolean; /** Comes from the claude.ai account, and is managed there. */ synced: boolean }
/** An outside service Claude can use. */
export interface Connector { name: string; title: string; description: string; url: string; link: string | null; /** As Claude Code reports it; null when it is not added. */ state: string | null; /** Added by hand on this PC, so it can be removed here. */ mine: boolean }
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
  /** Every request still waiting for the person. */
  | { type: 'asks'; asks: AccessAsk[] }
  /** Messages sent while the AI works, until it reads them. */
  | { type: 'queued'; conversationId: string; texts: string[] }
  /** An answer that had not begun is gone: it starts again under a new message. */
  | { type: 'gone'; messageId: string }
  /** The list changed as a whole: earlier Claude Code conversations were brought in. */
  | { type: 'conversations' }
  | { type: 'update'; update: UpdateState }
  /** Experience was earned. `gained`: items of the levels just reached, already put on where there was room. */
  | { type: 'progress'; progress: Progress; gained: string[]; settings: Settings | null }
  /** The buddy left for the desktop, or came back. */
  | { type: 'away'; away: boolean }
  /** Asked for from another NEXUS window. */
  | { type: 'show'; conversationId: string | null }

export interface SendRequest { conversationId: string | null; projectId: string | null; text: string; attachments: Attachment[]; model: string | null; temporary?: boolean; /** Some of it was dictated. */ spoken?: boolean }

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
  asks(): AccessAsk[]
  answerAsk(id: string, how: AccessAnswer): void
  /** Address of the Link site. */
  linkAddress(): string
  /** Sends a message again with other words. What followed it is kept: the new version then goes on in a copy. */
  editMessage(messageId: string, text: string, model: string | null): Promise<{ conversationId: string }>
  /** Copies a conversation up to this message, to try another way without losing the first. */
  fork(messageId: string): Conversation
  /** Gives a handed-over task its own conversation. */
  splitOff(messageId: string, index: number): Promise<string>
  findPlugins(text: string): Promise<{ list: Plugin[]; total: number }>
  installedPlugins(): Promise<Plugin[]>
  changePlugin(id: string, what: 'install' | 'uninstall' | 'enable' | 'disable'): Promise<boolean>
  /** Tells Claude Code where the official list of plugins is, when it knows none. */
  addOfficialPlugins(): Promise<void>
  findConnectors(text: string): Promise<Connector[]>
  connectors(): Promise<Connector[]>
  addConnector(name: string, url: string): Promise<boolean>
  removeConnector(name: string): Promise<boolean>
  signInConnector(name: string): void
  /** Address of a page made in a conversation, shown in a closed frame. */
  previewPage(html: string): string
  previewRoute(text: string, model: string | null, hasImages: boolean, hasPdf?: boolean): Promise<Route | null>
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
  progress(): Progress
  /** `2026-12`. */
  month(month: string): MonthReport
  /** Months with something in them, newest first. */
  months(): string[]
  /** The month that just ended, until it was shown once. */
  monthDue(): string | null
  monthSeen(month: string): void
  savePicture(name: string, png: string): Promise<boolean>
  /** Speech to text, on this PC. 16,000 samples a second. */
  transcribe(sound: Float32Array): Promise<string>
  /** False when another program already uses these keys. */
  quickWorks(): boolean
  updateState(): UpdateState
  checkForUpdate(): Promise<void>
  installUpdate(): Promise<void>
  about(): { version: string; dataFolder: string }
}
export const METHODS: (keyof NexusApi)[] = ['settings', 'saveSettings', 'pickClaude', 'connectClaude', 'forgetClaude', 'status', 'models', 'conversations', 'categories', 'saveCategory', 'deleteCategory', 'pickWorkFolder', 'searchConversations', 'messages', 'editConversation', 'deleteConversation', 'send', 'retry', 'stop', 'asks', 'answerAsk', 'linkAddress', 'editMessage', 'fork', 'splitOff', 'findPlugins', 'installedPlugins', 'changePlugin', 'addOfficialPlugins', 'findConnectors', 'connectors', 'addConnector', 'removeConnector', 'signInConnector', 'previewPage', 'previewRoute', 'routes', 'clearRoutes', 'optimizeLocally', 'optimizeWithClaude', 'openCrystal', 'projects', 'saveProject', 'pickProjectFolder', 'forgetProjectFolder', 'deleteProject', 'exportTheme', 'importTheme', 'exportData', 'eraseData', 'fileData', 'openFile', 'showFile', 'openPage', 'saveText', 'news', 'newsSeen', 'fetchSkin', 'progress', 'month', 'months', 'monthDue', 'monthSeen', 'savePicture', 'transcribe', 'quickWorks', 'updateState', 'checkForUpdate', 'installUpdate', 'about']
/** The same methods seen from the window: every call is asynchronous. */
export type RemoteApi = { [K in keyof NexusApi]: (...a: Parameters<NexusApi[K]>) => Promise<Awaited<ReturnType<NexusApi[K]>>> } & { onEvent(f: (e: ChatEvent) => void): () => void }
