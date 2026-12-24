// braindump desktop: a tray app that records or takes a typed dump on command.
// Commands come from the CLI (`braindump --press`, …) so any desktop can bind them to keys; see README.md.
const { app, BrowserWindow, Menu, Tray, ipcMain, nativeImage, session, screen } = require('electron')
const net = require('node:net')
const fs = require('node:fs')
const path = require('node:path')
// Shared with cli.cjs; packaged next to it in resources/ (outside the asar) so plain Node can load it too.
const { COMMANDS, socketPath, commandFrom } = require(app.isPackaged ? path.join(process.resourcesPath, 'commands.cjs') : './commands.cjs')

const web = app.isPackaged ? path.join(process.resourcesPath, 'web') : path.join(__dirname, '..', 'dist')
const icon = path.join(__dirname, 'icon.png')

let main = null // the full app
let recorder = null // small floating "recording" pill; also does the recording
let quick = null // floating box to type a dump
let tray = null
let quitting = false

// One running instance; later launches just hand their command over and exit.
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', (_e, argv) => run(commandFrom(argv) ?? 'show'))
  app.whenReady().then(start)
}

function start() {
  // Only the microphone is ever asked for, and only by our own pages.
  session.defaultSession.setPermissionRequestHandler((_wc, permission, done) => done(permission === 'media'))
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => permission === 'media')

  recorder = popup('recorder', { width: 360, height: 64, title: 'braindump · recording' })
  quick = popup('quick', { width: 560, height: 190, title: 'braindump · type' })
  // Hide the text box as soon as it loses focus, like a launcher.
  quick.on('blur', () => quick.hide())

  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'tray.png')).resize({ width: 22, height: 22 }))
  tray.setToolTip('braindump')
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open braindump', click: () => run('show') },
    { label: 'Record (tap again to send)', click: () => run('record') },
    { label: 'Type a thought', click: () => run('text') },
    { type: 'separator' },
    { label: 'Quit', click: () => run('quit') },
  ]))
  tray.on('click', () => run('show'))

  listen()
  const first = commandFrom(process.argv)
  if (first) run(first)
  else if (!process.argv.includes('--hidden')) run('show')
}

function popup(view, { width, height, title }) {
  const { workArea } = screen.getPrimaryDisplay()
  const win = new BrowserWindow({
    width, height, title, show: false, frame: false, resizable: false, alwaysOnTop: true,
    skipTaskbar: true, backgroundColor: '#00000000', transparent: true,
    x: Math.round(workArea.x + (workArea.width - width) / 2), y: workArea.y + 48,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), backgroundThrottling: false },
  })
  win.loadFile(path.join(web, 'index.html'), { hash: view })
  win.on('page-title-updated', (e) => e.preventDefault()) // keep the title: window rules match on it
  win.on('close', (e) => { if (!quitting) { e.preventDefault(); win.hide() } })
  return win
}

function showMain() {
  if (!main || main.isDestroyed()) {
    main = new BrowserWindow({
      width: 520, height: 820, title: 'braindump', icon, autoHideMenuBar: true, backgroundColor: '#000000',
      webPreferences: { preload: path.join(__dirname, 'preload.cjs') },
    })
    main.loadFile(path.join(web, 'index.html'))
    main.on('close', (e) => { if (!quitting) { e.preventDefault(); main.hide() } })
  }
  main.show()
  main.focus()
}

function run(command) {
  switch (command) {
    case 'show': return showMain()
    case 'text':
      quick.webContents.send('command', 'focus')
      quick.show()
      quick.focus()
      return
    case 'quit':
      quitting = true
      return app.quit()
    default: // press, release, record, stop, cancel: the recorder page decides what they mean right now
      recorder.webContents.send('command', command)
  }
}

// The recorder page says when it's busy so we can show or hide its pill.
ipcMain.on('recorder-state', (_e, state) => {
  if (state === 'idle') recorder.hide()
  else if (!recorder.isVisible()) recorder.showInactive() // don't steal focus from what you're doing
})
ipcMain.on('hide', (e) => BrowserWindow.fromWebContents(e.sender)?.hide())
ipcMain.on('open-app', () => showMain())

// A unix socket so `braindump --press` from a key binding reaches us in milliseconds
// (see cli.cjs) instead of booting a second Electron just to forward the command.
function listen() {
  const file = socketPath()
  try { fs.unlinkSync(file) } catch { /* not there */ }
  const server = net.createServer((conn) => {
    conn.setEncoding('utf8')
    let buf = ''
    conn.on('data', (chunk) => {
      buf += chunk
      let nl
      while ((nl = buf.indexOf('\n')) >= 0) {
        const command = buf.slice(0, nl).trim()
        buf = buf.slice(nl + 1)
        if (COMMANDS.includes(command)) run(command)
      }
    })
    conn.on('error', () => {})
  })
  server.listen(file, () => fs.chmodSync(file, 0o600))
  app.on('will-quit', () => { server.close(); try { fs.unlinkSync(file) } catch { /* gone */ } })
}

app.on('before-quit', () => { quitting = true })
app.on('window-all-closed', () => { /* keep running in the tray */ })
