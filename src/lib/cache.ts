import type { Entry, Item } from './types'

/** The last data loaded from the server, so the app can be read without a connection. */
export interface Saved {
  at: string
  language: string
  items: Item[]
  entries: Entry[]
}

const PREFIX = 'braindump.saved.'

export function readSaved(userId: string): Saved | null {
  try {
    const saved = JSON.parse(localStorage.getItem(PREFIX + userId) ?? 'null')
    return Array.isArray(saved?.items) && Array.isArray(saved?.entries) ? saved : null
  } catch { return null }
}

/** The Gemini key is left out on purpose: it isn't needed to read, so it stays off the disk. */
export function writeSaved(userId: string, saved: Saved) {
  try { localStorage.setItem(PREFIX + userId, JSON.stringify(saved)) } catch { /* storage full or unavailable */ }
}

/** Signing out leaves nothing readable behind. */
export function clearSaved() {
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith(PREFIX)) localStorage.removeItem(key)
  } catch { /* storage unavailable */ }
}
