import { Capacitor, registerPlugin } from '@capacitor/core'

export type Theme = 'system' | 'light' | 'dark'

const KEY = 'braindump.theme'
const BG = { light: '#f3f6fa', dark: '#0c1118' } // --bg of each theme
const darkQuery = matchMedia('(prefers-color-scheme: dark)')

// On Android the status/navigation bar icons have to flip with the theme, or they vanish.
const native = Capacitor.isNativePlatform() ? registerPlugin<{ setDark(o: { dark: boolean }): Promise<void> }>('AppTheme') : null

export function getTheme(): Theme {
  const saved = localStorage.getItem(KEY)
  return saved === 'light' || saved === 'dark' ? saved : 'system'
}

function apply() {
  const theme = getTheme()
  const dark = theme === 'dark' || (theme === 'system' && darkQuery.matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? BG.dark : BG.light)
  native?.setDark({ dark }).catch(() => { /* older app build without the plugin */ })
}

export function setTheme(theme: Theme) {
  if (theme === 'system') localStorage.removeItem(KEY)
  else localStorage.setItem(KEY, theme)
  apply()
}

/** Applies the saved choice and follows the system while it's set to "system". */
export function initTheme() {
  apply()
  darkQuery.addEventListener('change', apply)
}
