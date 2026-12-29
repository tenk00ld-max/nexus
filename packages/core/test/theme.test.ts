import { describe, expect, it } from 'vitest'
import { BUILT_IN_THEMES, contrast, DEFAULT_PERSONALITY, NEXUS_THEME, parseTheme, personalityPrompt, themeVars } from '../src/index.ts'

describe('theme', () => {
  it('uses the exact brand palette', () => expect(NEXUS_THEME.colors).toEqual({ bg: '#080808', panel: '#101010', surface: '#191919', accent: '#FF7628', secondary: '#FF963D', glow: '#FF963D', text: '#F5F5F5', muted: '#929292' }))
  it('survives an export and import', () => expect(parseTheme(JSON.parse(JSON.stringify(NEXUS_THEME)))).toEqual(NEXUS_THEME))
  it('fills in missing settings', () => expect(parseTheme({ name: 'x', colors: { accent: '#00ff00' } })).toMatchObject({ name: 'x', colors: { accent: '#00FF00', bg: '#080808' } }))
  it.each([
    [{ colors: { bg: 'red;} body{display:none' } }], [{ font: 'x"; } * { color: red' }], [{ wallpaper: 'https://spy.example/a.png' }],
    [{ wallpaper: 'data:image/svg+xml;base64,AAAA' }], [{ textSize: 900 }], [{ wallpaperBlur: 41 }], [{ wallpaperLight: 0 }], ['nope'], [null], [[]]
  ])('rejects %j', bad => expect(() => parseTheme(bad)).toThrow())
  it.each(BUILT_IN_THEMES)('$name is valid and easy to read', t => { expect(parseTheme(t)).toEqual(t); for (const c of [t.colors.text, t.colors.muted]) for (const b of [t.colors.bg, t.colors.panel, t.colors.surface]) expect(contrast(c, b)).toBeGreaterThan(4.5) })
  it('gives an older theme a second colour', () => expect(parseTheme({ colors: { glow: '#123456' } }).colors.secondary).toBe('#123456'))
  it('gives a theme from before 0.4 the wallpaper it had', () => expect(parseTheme({ name: 'old' })).toMatchObject({ wallpaperBlur: 0, wallpaperLight: 45 }))
  it('measures contrast', () => expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21, 1))
  it('gives CSS variables', () => expect(themeVars(NEXUS_THEME)['--accent']).toBe('#FF7628'))
})

describe('personality', () => {
  it('turns settings into instructions', () => {
    const p = personalityPrompt({ ...DEFAULT_PERSONALITY, name: 'Ada', humor: 'none', detail: 'brief', rules: ['Always answer in French', '  '] })
    expect(p).toContain('Ada'); expect(p).toContain('Always answer in French'); expect(p).toMatch(/brief|short/i); expect(p).not.toContain('- \n')
  })
})
