import { describe, expect, it } from 'vitest'
import { contrast, DEFAULT_PERSONALITY, NEXUS_THEME, parseTheme, personalityPrompt, themeVars } from '../src/index.ts'

describe('theme', () => {
  it('uses the exact brand palette', () => expect(NEXUS_THEME.colors).toEqual({ bg: '#080808', panel: '#101010', surface: '#191919', accent: '#FF7628', glow: '#FF963D', text: '#F5F5F5', muted: '#929292' }))
  it('survives an export and import', () => expect(parseTheme(JSON.parse(JSON.stringify(NEXUS_THEME)))).toEqual(NEXUS_THEME))
  it('fills in missing settings', () => expect(parseTheme({ name: 'x', colors: { accent: '#00ff00' } })).toMatchObject({ name: 'x', colors: { accent: '#00FF00', bg: '#080808' } }))
  it.each([
    [{ colors: { bg: 'red;} body{display:none' } }], [{ font: 'x"; } * { color: red' }], [{ wallpaper: 'https://spy.example/a.png' }],
    [{ wallpaper: 'data:image/svg+xml;base64,AAAA' }], [{ textSize: 900 }], ['nope'], [null], [[]]
  ])('rejects %j', bad => expect(() => parseTheme(bad)).toThrow())
  it('measures contrast', () => expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21, 1))
  it('gives CSS variables', () => expect(themeVars(NEXUS_THEME)['--accent']).toBe('#FF7628'))
})

describe('personality', () => {
  it('turns settings into instructions', () => {
    const p = personalityPrompt({ ...DEFAULT_PERSONALITY, name: 'Ada', humor: 'none', detail: 'brief', rules: ['Always answer in French', '  '] })
    expect(p).toContain('Ada'); expect(p).toContain('Always answer in French'); expect(p).toMatch(/brief|short/i); expect(p).not.toContain('- \n')
  })
})
