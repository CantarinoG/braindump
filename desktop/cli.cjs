// Runs as plain Node (ELECTRON_RUN_AS_NODE=1) from the `braindump` launcher: delivers one command to the
// running app over its socket and exits. Exit code 1 means the app isn't running, so the launcher starts it.
const net = require('node:net')
const { socketPath, commandFrom } = require('./commands.cjs')

const command = commandFrom(process.argv)
if (!command) process.exit(2)
const conn = net.createConnection(socketPath(), () => conn.end(`${command}\n`))
conn.on('close', (hadError) => process.exit(hadError ? 1 : 0))
conn.on('error', () => process.exit(1))
setTimeout(() => process.exit(1), 2000)
