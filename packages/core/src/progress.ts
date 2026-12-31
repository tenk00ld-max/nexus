/** The buddy grows with the work done: experience, levels, and what each level gives it. */
export const SLOTS = ['head', 'chest', 'legs', 'feet', 'back', 'hand', 'shoulder', 'pocket', 'magic'] as const
export type Slot = (typeof SLOTS)[number]
export const METALS = ['leather', 'iron', 'gold', 'diamond', 'netherite'] as const
export type Metal = (typeof METALS)[number]
export interface Item { id: string; slot: Slot; level: number; /** Armour only. */ metal?: Metal; name: [en: string, fr: string]; /** What the buddy does with it. */ does: [en: string, fr: string] }

const METAL: Record<Metal, [string, string]> = { leather: ['Leather', 'en cuir'], iron: ['Iron', 'en fer'], gold: ['Golden', 'en or'], diamond: ['Diamond', 'en diamant'], netherite: ['Netherite', 'en netherite'] }
const PIECE = { feet: ['boots', 'Bottes'], head: ['helmet', 'Casque'], chest: ['chestplate', 'Plastron'], legs: ['leggings', 'Jambières'] } as const
const armour = (metal: Metal, levels: [feet: number, head: number, chest: number, legs: number]): Item[] => (['feet', 'head', 'chest', 'legs'] as const).map((slot, i) => ({ id: `${metal}-${slot}`, slot, metal, level: levels[i]!, name: [`${METAL[metal][0]} ${PIECE[slot][0]}`, `${PIECE[slot][1]} ${METAL[metal][1]}`], does: ['Worn, and rather well.', 'Se porte, et plutôt bien.'] }))

export const ITEMS: Item[] = [
  { id: 'torch', slot: 'hand', level: 2, name: ['Torch', 'Torche'], does: ['Lights its way.', 'Éclaire son chemin.'] },
  { id: 'pickaxe', slot: 'hand', level: 5, name: ['Pickaxe', 'Pioche'], does: ['Digs into whatever it stands on.', 'Creuse là où il se tient.'] },
  { id: 'pearl', slot: 'hand', level: 8, name: ['Ender pearl', 'Perle de l’Ender'], does: ['Throws it, and lands where it falls.', 'La lance, et se téléporte où elle tombe.'] },
  { id: 'rod', slot: 'hand', level: 15, name: ['Fishing rod', 'Canne à pêche'], does: ['Sits on an edge and fishes.', 'S’assoit au bord et pêche.'] },
  { id: 'sword', slot: 'hand', level: 22, name: ['Diamond sword', 'Épée en diamant'], does: ['Trains against enemies only it can see.', 'S’entraîne contre des ennemis invisibles.'] },
  { id: 'cape', slot: 'back', level: 9, name: ['Cape', 'Cape'], does: ['In the colour of your theme.', 'De la couleur de ton thème.'] },
  { id: 'elytra', slot: 'back', level: 12, name: ['Elytra', 'Élytres'], does: ['Flies from one place to another.', 'Vole d’un endroit à l’autre.'] },
  { id: 'parrot', slot: 'shoulder', level: 21, name: ['Parrot', 'Perroquet'], does: ['Sits on its shoulder and looks around.', 'Se pose sur son épaule et regarde partout.'] },
  { id: 'firework', slot: 'pocket', level: 16, name: ['Firework rocket', 'Feu d’artifice'], does: ['Lights one when a task is done.', 'En lance un quand un travail est fini.'] },
  { id: 'jukebox', slot: 'pocket', level: 23, name: ['Jukebox', 'Jukebox'], does: ['Brings it out to dance.', 'Le sort pour danser.'] },
  { id: 'totem', slot: 'pocket', level: 28, name: ['Totem of undying', 'Totem d’immortalité'], does: ['Gets back up when something fails.', 'Se relève quand quelque chose rate.'] },
  { id: 'book', slot: 'magic', level: 40, name: ['Enchanted book', 'Livre enchanté'], does: ['Makes everything it wears shimmer.', 'Fait briller tout ce qu’il porte.'] },
  ...armour('leather', [3, 4, 6, 7]), ...armour('iron', [10, 11, 13, 14]), ...armour('gold', [17, 18, 19, 20]), ...armour('diamond', [24, 25, 26, 27]), ...armour('netherite', [30, 32, 34, 36])
].sort((a, b) => a.level - b.level) as Item[]
export const item = (id: string | null | undefined) => ITEMS.find(i => i.id === id)

/** What it wears, by place. Null: left empty on purpose. */
export type Wears = Partial<Record<Slot, string | null>>
export const okWears = (w: unknown): w is Wears => !!w && typeof w === 'object' && Object.entries(w).every(([slot, id]) => (SLOTS as readonly string[]).includes(slot) && (id === null || item(id as string)?.slot === slot))
/** New things are put on when their place is free, or when they are better armour than what is there. */
export function dress(w: Wears, gained: Item[]): Wears {
  const out = { ...w }; for (const i of gained) { const has = out[i.slot], now = item(has); if (has === undefined || now?.metal && i.metal && METALS.indexOf(i.metal) > METALS.indexOf(now.metal)) out[i.slot] = i.id } return out
}

/** One thing that was done: a message sent, or an answer received. */
export interface Deed { at: number; kind: 'sent' | 'answer'; /** The project, or else the conversation. */ place: string; conversation: string; model: string | null; words: number; tokens: number; files: number; steps: number; ms: number; spoken: boolean }
export const worth = (d: Pick<Deed, 'kind' | 'words' | 'files' | 'steps'>) => d.kind === 'sent' ? 5 + Math.min(5, Math.floor(d.words / 20)) : 10 + Math.min(5, d.files) * 5 + Math.min(20, d.steps)
/** Experience needed to reach a level. */
export const xpFor = (level: number) => 20 * level * (level - 1)
export const levelOf = (xp: number) => Math.floor((1 + Math.sqrt(1 + Math.max(0, xp) / 5)) / 2)
export const gains = (from: number, to: number) => ITEMS.filter(i => i.level > from && i.level <= to)
export interface Progress { xp: number; level: number; /** Share of the way to the next level, 0 to 1. */ part: number; left: number; next: Item | null }
export function progress(xp: number): Progress {
  const level = levelOf(xp), a = xpFor(level), b = xpFor(level + 1); return { xp, level, part: (xp - a) / (b - a), left: b - xp, next: ITEMS.find(i => i.level > level) ?? null }
}
