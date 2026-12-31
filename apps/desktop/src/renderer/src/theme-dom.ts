import { BUBBLES, isDark, PANELS, themeVars, type Theme } from '@nexus/core'

/** Puts a theme on the page. */
export function applyTheme(theme: Theme, language: string) {
  const r = document.documentElement; for (const [k, v] of Object.entries(themeVars(theme))) r.style.setProperty(k, v); r.style.colorScheme = isDark(theme) ? 'dark' : 'light'; r.lang = language; r.classList.toggle('still', !theme.animations); r.classList.toggle('wallpapered', !!theme.wallpaper); r.classList.toggle('right-bar', theme.sidebar === 'right')
  for (const [p, all, v] of [['p', PANELS, theme.panels], ['b', BUBBLES, theme.bubbles]] as const) for (const x of all) r.classList.toggle(`${p}-${x}`, x === v)
}
