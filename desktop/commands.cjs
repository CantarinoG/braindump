// Shared by the app (main.cjs) and the quick command-line client (cli.cjs).
const path = require('node:path')
const os = require('node:os')

/**
 * press/release: bind both to one key (press + release) for "tap to toggle, hold to talk".
 * record: toggle. stop: send now. cancel: throw the recording away.
 * text: open the box to type. show: open the app. quit: exit.
 */
const COMMANDS = ['press', 'release', 'record', 'stop', 'cancel', 'text', 'show', 'quit']

function socketPath() {
  const dir = process.env.XDG_RUNTIME_DIR || os.tmpdir()
  return path.join(dir, `braindump-${process.getuid?.() ?? 'user'}.sock`)
}

/** The command in argv (`--press`, `--text`…), if any. */
function commandFrom(argv) {
  for (const arg of argv) {
    const name = arg.replace(/^--/, '')
    if (arg.startsWith('--') && COMMANDS.includes(name)) return name
  }
  return null
}

module.exports = { COMMANDS, socketPath, commandFrom }
