// The bridge the web app sees as window.braindump (see src/lib/desktop.ts).
const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('braindump', {
  onCommand: (callback) => {
    const listener = (_e, command) => callback(command)
    ipcRenderer.on('command', listener)
    return () => ipcRenderer.removeListener('command', listener)
  },
  setRecorderState: (state) => ipcRenderer.send('recorder-state', state),
  hide: () => ipcRenderer.send('hide'),
  openApp: () => ipcRenderer.send('open-app'),
})
