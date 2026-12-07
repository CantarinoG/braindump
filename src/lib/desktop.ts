// Bridge to the Linux desktop app (desktop/preload.cjs). Undefined in the browser and on Android.

export type DesktopCommand = 'press' | 'release' | 'record' | 'stop' | 'cancel' | 'focus'

interface DesktopBridge {
  onCommand(callback: (command: DesktopCommand) => void): () => void
  setRecorderState(state: 'idle' | 'recording' | 'sending' | 'sent' | 'error'): void
  hide(): void
  openApp(): void
}

export const desktop = (window as unknown as { braindump?: DesktopBridge }).braindump

/** Which small desktop window this page is ("recorder", "quick"), or null for the full app. */
export const desktopView = desktop && ['recorder', 'quick'].includes(location.hash.slice(1)) ? location.hash.slice(1) : null
