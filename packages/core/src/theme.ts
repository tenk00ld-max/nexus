export const COLOR_KEYS = ['bg', 'panel', 'surface', 'accent', 'secondary', 'glow', 'text', 'muted'] as const
export type ColorKey = (typeof COLOR_KEYS)[number]
export interface Theme {
  name: string
  colors: Record<ColorKey, string>
  /** One of the bundled fonts, or the name of a font installed on the PC. */
  font: string
  /** Pixels. */
  textSize: number
  radius: number
  /** Share of the panels that lets the wallpaper through, 0 to 60. */
  transparency: number
  /** A picture stored inside the theme as a data URL, or null. */
  wallpaper: string | null
  /** Blur of the wallpaper, 0 to 40 pixels. */
  wallpaperBlur: number
  /** How much of the wallpaper's own light is kept, 10 to 100. */
  wallpaperLight: number
  animations: boolean
  sounds: boolean
  sidebar: 'left' | 'right'
  density: 'comfortable' | 'compact'
  /** What lies behind everything when there is no wallpaper. */
  backdrop: (typeof BACKDROPS)[number]
  panels: (typeof PANELS)[number]
  bubbles: (typeof BUBBLES)[number]
  titleFont: string
  /** Width of the title letters, 75 to 125. Only Mona Sans can stretch. */
  titleWidth: number
  /** Light around active things, 0 to 100. */
  halo: number
  /** Strength of the lines, 0 to 30. */
  lines: number
  /** Widest a conversation gets, pixels. */
  chatWidth: number
  /** The black hole on the empty workspace. */
  hole: boolean
}
export const BACKDROPS = ['plain', 'stars', 'halo', 'gradient', 'grid'] as const
export const PANELS = ['solid', 'glass', 'floating'] as const
export const BUBBLES = ['filled', 'tinted', 'outline'] as const
export const FONTS = ['Mona Sans', 'Atkinson Hyperlegible', 'Literata', 'JetBrains Mono', 'System'] as const
export const NEXUS_THEME: Theme = {
  name: 'Nexus', colors: { bg: '#080808', panel: '#101010', surface: '#191919', accent: '#FF7628', secondary: '#FF963D', glow: '#FF963D', text: '#F5F5F5', muted: '#929292' },
  font: 'Mona Sans', textSize: 15, radius: 12, transparency: 30, wallpaper: null, wallpaperBlur: 0, wallpaperLight: 45, animations: true, sounds: false, sidebar: 'left', density: 'comfortable',
  backdrop: 'stars', panels: 'glass', bubbles: 'filled', titleFont: 'Mona Sans', titleWidth: 125, halo: 40, lines: 9, chatWidth: 800, hole: true
}
const look = (name: string, [bg, panel, surface, accent, secondary, glow, text, muted]: string[], more: Partial<Theme> = {}): Theme => ({ ...NEXUS_THEME, name, colors: { bg, panel, surface, accent, secondary, glow, text, muted } as Theme['colors'], ...more })
export const BUILT_IN_THEMES: Theme[] = [
  NEXUS_THEME,
  look('Event horizon', ['#000000', '#050505', '#121212', '#FF7628', '#F5F5F5', '#FF963D', '#F5F5F5', '#8C8C8C'], { radius: 4, density: 'compact', backdrop: 'plain' }),
  look('Deep field', ['#050A14', '#0A1222', '#121D33', '#4C9DFF', '#FFB454', '#86BEFF', '#EEF4FF', '#8A99B5'], { panels: 'glass', transparency: 25 }),
  look('Nebula', ['#0D0714', '#150D20', '#211530', '#E05FB4', '#7C8CFF', '#FF94D4', '#F8F0FA', '#A291AE'], { backdrop: 'gradient', panels: 'floating', radius: 18, bubbles: 'tinted' }),
  look('Aurora', ['#04100E', '#081916', '#0F2722', '#3DDC97', '#5BC8F5', '#8BF0C2', '#EDFAF5', '#82A298'], { backdrop: 'halo', bubbles: 'tinted' }),
  look('Red giant', ['#100606', '#190B0A', '#281312', '#FF4B3E', '#FFC247', '#FF8379', '#FCF1EF', '#AB908C'], { backdrop: 'halo', halo: 60 }),
  look('Moon base', ['#1A1C1E', '#212427', '#2D3135', '#E8E4D8', '#FF7628', '#FFFFFF', '#F2F2EF', '#A2A7AB'], { backdrop: 'grid', radius: 6 }),
  look('Daylight', ['#F2F2F2', '#FAFAFA', '#FFFFFF', '#C24A00', '#1F4E79', '#A84300', '#141414', '#626262'], { backdrop: 'plain', halo: 10 })
]
/** Starting points for the colour pickers. */
export const SWATCHES = ['#FF7628', '#FF4B3E', '#E05FB4', '#A77BFF', '#4C9DFF', '#5BC8F5', '#3DDC97', '#C6E048', '#FFC247', '#F5F5F5']
export const GROUNDS = ['#080808', '#000000', '#050A14', '#0D0714', '#04100E', '#100606', '#1A1C1E', '#F2F2F2']

export const MAX_WALLPAPER = 12_000_000
/** Checks a theme from a file. Nothing that could smuggle CSS or reach the network gets through. */
export function parseTheme(input: unknown): Theme {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('not-a-theme')
  const i = input as Record<string, unknown>, bad = (k: string): never => { throw new Error(`invalid:${k}`) }
  const num = (k: 'textSize' | 'radius' | 'transparency' | 'titleWidth' | 'halo' | 'lines' | 'chatWidth' | 'wallpaperBlur' | 'wallpaperLight', lo: number, hi: number) => {
    const v = i[k]; return v === undefined ? NEXUS_THEME[k] : typeof v === 'number' && v >= lo && v <= hi ? v : bad(k)
  }
  const bool = (k: 'animations' | 'sounds' | 'hole') => { const v = i[k]; return v === undefined ? NEXUS_THEME[k] : typeof v === 'boolean' ? v : bad(k) }
  const one = <T extends string>(k: 'sidebar' | 'density' | 'backdrop' | 'panels' | 'bubbles', all: readonly T[]): T => { const v = i[k]; return v === undefined ? NEXUS_THEME[k] as T : all.includes(v as T) ? v as T : bad(k) }
  const given = i.colors === undefined ? {} : i.colors && typeof i.colors === 'object' ? i.colors as Record<string, unknown> : bad('colors')
  const colors = Object.fromEntries(COLOR_KEYS.map(k => {
    const v = (given as Record<string, unknown>)[k]; if (v === undefined) return [k, k === 'secondary' && typeof given.glow === 'string' && /^#[0-9a-f]{6}$/i.test(given.glow) ? given.glow.toUpperCase() : NEXUS_THEME.colors[k]] // themes from before 0.2 have no second colour
    return [k, typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toUpperCase() : bad(`colors.${k}`)]
  })) as Record<ColorKey, string>
  const face = (k: 'font' | 'titleFont') => { const v = i[k]; return v === undefined ? NEXUS_THEME[k] : typeof v === 'string' && /^[\p{L}\p{N} _-]{1,50}$/u.test(v) ? v : bad(k) }
  const w = i.wallpaper ?? null
  const wallpaper = w === null ? null : typeof w === 'string' && w.length <= MAX_WALLPAPER && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(w) ? w : bad('wallpaper')
  const name = i.name === undefined ? 'Theme' : typeof i.name === 'string' && i.name.trim() ? i.name.trim().slice(0, 60) : bad('name')
  return { name, colors, font: face('font'), titleFont: face('titleFont'), titleWidth: num('titleWidth', 75, 125), halo: num('halo', 0, 100), lines: num('lines', 0, 30), chatWidth: num('chatWidth', 560, 1400), hole: bool('hole'), backdrop: one('backdrop', BACKDROPS), panels: one('panels', PANELS), bubbles: one('bubbles', BUBBLES), textSize: num('textSize', 12, 22), radius: num('radius', 0, 28), transparency: num('transparency', 0, 60), wallpaper, wallpaperBlur: num('wallpaperBlur', 0, 40), wallpaperLight: num('wallpaperLight', 10, 100), animations: bool('animations'), sounds: bool('sounds'), sidebar: one('sidebar', ['left', 'right'] as const), density: one('density', ['comfortable', 'compact'] as const) }
}

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
/** WCAG contrast ratio, 1 to 21. */
export const contrast = (a: string, b: string) => { const [x, y] = [luminance(a), luminance(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
export const isDark = (t: Theme) => luminance(t.colors.bg) < 0.2

const VARIABLE: Record<string, string> = { 'Mona Sans': 'Mona Sans Variable', Literata: 'Literata Variable', 'JetBrains Mono': 'JetBrains Mono Variable' }
const family = (f: string) => f === 'System' ? 'system-ui, sans-serif' : `"${VARIABLE[f] ?? f}", system-ui, sans-serif`

export const themeVars = (t: Theme): Record<string, string> => ({
  ...Object.fromEntries(COLOR_KEYS.map(k => [`--${k}`, t.colors[k]])),
  '--on-accent': contrast(t.colors.accent, '#080808') >= contrast(t.colors.accent, '#FFFFFF') ? '#080808' : '#FFFFFF',
  '--on-secondary': contrast(t.colors.secondary, '#080808') >= contrast(t.colors.secondary, '#FFFFFF') ? '#080808' : '#FFFFFF',
  '--title-font': family(t.titleFont), '--title-width': `${t.titleWidth}%`, '--halo': `${t.halo / 100}`, '--line-strength': `${t.lines}%`, '--chat-width': `${t.chatWidth}px`,
  '--font': family(t.font),
  '--text-size': `${t.textSize}px`, '--radius': `${t.radius}px`, '--panel-opacity': `${100 - t.transparency}%`,
  '--gap': t.density === 'compact' ? '0.75' : '1'
})
