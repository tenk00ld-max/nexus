export const COLOR_KEYS = ['bg', 'panel', 'surface', 'accent', 'glow', 'text', 'muted'] as const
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
  animations: boolean
  sounds: boolean
  sidebar: 'left' | 'right'
  density: 'comfortable' | 'compact'
}
export const FONTS = ['Mona Sans', 'Atkinson Hyperlegible', 'Literata', 'JetBrains Mono', 'System'] as const
export const NEXUS_THEME: Theme = {
  name: 'Nexus', colors: { bg: '#080808', panel: '#101010', surface: '#191919', accent: '#FF7628', glow: '#FF963D', text: '#F5F5F5', muted: '#929292' },
  font: 'Mona Sans', textSize: 15, radius: 12, transparency: 0, wallpaper: null, animations: true, sounds: false, sidebar: 'left', density: 'comfortable'
}
export const BUILT_IN_THEMES: Theme[] = [
  NEXUS_THEME,
  { ...NEXUS_THEME, name: 'Event horizon', colors: { bg: '#000000', panel: '#050505', surface: '#121212', accent: '#FF7628', glow: '#FF963D', text: '#F5F5F5', muted: '#8C8C8C' }, radius: 4, density: 'compact' },
  { ...NEXUS_THEME, name: 'Daylight', colors: { bg: '#F2F2F2', panel: '#FAFAFA', surface: '#FFFFFF', accent: '#C24A00', glow: '#E8650F', text: '#141414', muted: '#626262' } }
]

export const MAX_WALLPAPER = 12_000_000
/** Checks a theme from a file. Nothing that could smuggle CSS or reach the network gets through. */
export function parseTheme(input: unknown): Theme {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('not-a-theme')
  const i = input as Record<string, unknown>, bad = (k: string): never => { throw new Error(`invalid:${k}`) }
  const num = (k: 'textSize' | 'radius' | 'transparency', lo: number, hi: number) => {
    const v = i[k]; return v === undefined ? NEXUS_THEME[k] : typeof v === 'number' && v >= lo && v <= hi ? v : bad(k)
  }
  const bool = (k: 'animations' | 'sounds') => { const v = i[k]; return v === undefined ? NEXUS_THEME[k] : typeof v === 'boolean' ? v : bad(k) }
  const one = <T extends string>(k: 'sidebar' | 'density', all: readonly T[]): T => { const v = i[k]; return v === undefined ? NEXUS_THEME[k] as T : all.includes(v as T) ? v as T : bad(k) }
  const given = i.colors === undefined ? {} : i.colors && typeof i.colors === 'object' ? i.colors as Record<string, unknown> : bad('colors')
  const colors = Object.fromEntries(COLOR_KEYS.map(k => {
    const v = (given as Record<string, unknown>)[k]; if (v === undefined) return [k, NEXUS_THEME.colors[k]]
    return [k, typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toUpperCase() : bad(`colors.${k}`)]
  })) as Record<ColorKey, string>
  const font = i.font === undefined ? NEXUS_THEME.font : typeof i.font === 'string' && /^[\p{L}\p{N} _-]{1,50}$/u.test(i.font) ? i.font : bad('font')
  const w = i.wallpaper ?? null
  const wallpaper = w === null ? null : typeof w === 'string' && w.length <= MAX_WALLPAPER && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(w) ? w : bad('wallpaper')
  const name = i.name === undefined ? 'Theme' : typeof i.name === 'string' && i.name.trim() ? i.name.trim().slice(0, 60) : bad('name')
  return { name, colors, font, textSize: num('textSize', 12, 22), radius: num('radius', 0, 28), transparency: num('transparency', 0, 60), wallpaper, animations: bool('animations'), sounds: bool('sounds'), sidebar: one('sidebar', ['left', 'right'] as const), density: one('density', ['comfortable', 'compact'] as const) }
}

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
/** WCAG contrast ratio, 1 to 21. */
export const contrast = (a: string, b: string) => { const [x, y] = [luminance(a), luminance(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
export const isDark = (t: Theme) => luminance(t.colors.bg) < 0.2

export const themeVars = (t: Theme): Record<string, string> => ({
  ...Object.fromEntries(COLOR_KEYS.map(k => [`--${k}`, t.colors[k]])),
  '--on-accent': contrast(t.colors.accent, '#080808') >= contrast(t.colors.accent, '#FFFFFF') ? '#080808' : '#FFFFFF',
  '--font': t.font === 'System' ? 'system-ui, sans-serif' : `"${t.font === 'Mona Sans' ? 'Mona Sans Variable' : t.font === 'Literata' ? 'Literata Variable' : t.font === 'JetBrains Mono' ? 'JetBrains Mono Variable' : t.font}", system-ui, sans-serif`,
  '--text-size': `${t.textSize}px`, '--radius': `${t.radius}px`, '--panel-opacity': `${100 - t.transparency}%`,
  '--gap': t.density === 'compact' ? '0.75' : '1'
})
