#!/usr/bin/env node
// Copies one person's braindump data from braindump's own Supabase project to the one it now shares
// with Habitlock. Signs in to both as that person, so each side only allows access to their own rows.
//
// Run it with:  node scripts/copy-to-shared-project.mjs
//
// - Passwords are typed here and sent only to Supabase; nothing is written to disk.
// - The old project is only read. Running this again is safe: rows already copied are left alone.
import readline from 'node:readline'
import { Writable } from 'node:stream'

// Publishable keys: they ship inside the apps and give no access without signing in.
const OLD = {
  name: 'old braindump', schema: 'public',
  url: process.env.OLD_URL ?? 'https://rplestfxmxlcyqncnasj.supabase.co',
  key: process.env.OLD_KEY ?? 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJwbGVzdGZ4bXhsY3lxbmNuYXNqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY1NjkyNjQsImV4cCI6MjExMjE0NTI2NH0.-N6uIPdOZHo7yRmmYcQvkmHKxuYcC3avEWyAWg5xZY8',
}
const NEW = {
  name: 'Habitlock', schema: 'braindump',
  url: process.env.NEW_URL ?? 'https://qbznwaknuomjqrqrfmep.supabase.co',
  key: process.env.NEW_KEY ?? 'sb_publishable__x0GZ1VaiMRs7R1o1aA3ng_hPJahaur',
}
const TABLES = {
  items: ['id', 'parent_id', 'title', 'description', 'status', 'created_at', 'updated_at', 'completed_at'],
  entries: ['id', 'raw_text', 'status', 'summary', 'review', 'error', 'attempts', 'created_at', 'processed_at'],
  settings: ['language', 'model', 'gemini_api_key'],
}

let hide = false
const screen = new Writable({ write(chunk, _enc, done) { if (!hide) process.stdout.write(chunk); done() } })
const input = readline.createInterface({ input: process.stdin, output: screen, terminal: process.stdin.isTTY })
const lines = input[Symbol.asyncIterator]()
async function ask(question, secret = false) {
  process.stdout.write(question)
  hide = secret
  const { value } = await lines.next()
  hide = false
  if (secret) process.stdout.write('\n')
  return value ?? ''
}

async function request(project, path, { method = 'GET', body, token, headers = {} } = {}) {
  const res = await fetch(project.url + path, {
    method,
    headers: {
      apikey: project.key, 'Content-Type': 'application/json',
      'Accept-Profile': project.schema, 'Content-Profile': project.schema,
      ...(token && { Authorization: `Bearer ${token}` }), ...headers,
    },
    body: body && JSON.stringify(body),
  })
  const text = await res.text()
  const data = text ? JSON.parse(text) : null
  if (!res.ok) throw new Error(`${project.name}: ${data?.msg ?? data?.message ?? data?.error_description ?? `HTTP ${res.status}`}`)
  return data
}

async function signIn(project, email, password) {
  const session = await request(project, '/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } })
  return { ...project, token: session.access_token, userId: session.user.id }
}

const PAGE = 500
async function readAll(project, table) {
  const rows = []
  const order = table === 'settings' ? 'user_id' : 'id'
  for (;;) {
    const page = await request(project, `/rest/v1/${table}?select=${TABLES[table].join(',')}&order=${order}&limit=${PAGE}&offset=${rows.length}`, { token: project.token })
    rows.push(...page)
    if (page.length < PAGE) return rows
  }
}

/** The same row on both sides, ignoring how each database writes a date. */
const same = (table, a, b) => TABLES[table].every((c) => {
  if (c.endsWith('_at') && a[c] && b[c]) return Date.parse(a[c]) === Date.parse(b[c])
  return JSON.stringify(a[c] ?? null) === JSON.stringify(b[c] ?? null)
})

async function main() {
  const email = (await ask('Email: ')).trim()
  const from = await signIn(OLD, email, await ask('Old braindump password (hidden): ', true))
  const to = await signIn(NEW, email, await ask('Habitlock password (hidden): ', true))
  // Look at everything on the new side first, so nothing is written if the tables can't be reached.
  const before = {}
  for (const table of Object.keys(TABLES)) before[table] = await readAll(to, table)

  let ok = true
  for (const table of Object.keys(TABLES)) {
    const rows = await readAll(from, table)
    const unsafe = table === 'entries' && rows.filter((r) => ['pending', 'processing'].includes(r.status)).length
    if (unsafe) throw new Error(`${unsafe} dump(s) are still being organized. Open the old app, wait for them, and run this again.`)
    const settings = table === 'settings'
    const have = new Set(before[table].map((r) => r.id))
    const missing = settings ? (before.settings.length ? [] : rows) : rows.filter((r) => !have.has(r.id))
    if (missing.length) {
      // One request, so a project and its steps are saved together or not at all.
      await request(to, `/rest/v1/${table}?on_conflict=${settings ? 'user_id' : 'id'}`, {
        method: 'POST', token: to.token, body: missing.map((r) => ({ ...r, user_id: to.userId })),
        headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
      })
    }
    const after = await readAll(to, table)
    if (settings) {
      console.log(`settings: ${missing.length ? 'copied' : rows.length ? 'already there, left alone' : 'none to copy'}`)
      if (missing.length && !same(table, rows[0], after[0] ?? {})) ok = false
      continue
    }
    const byId = new Map(after.map((r) => [r.id, r]))
    const lost = rows.filter((r) => !byId.has(r.id)).length
    const changed = missing.filter((r) => byId.has(r.id) && !same(table, r, byId.get(r.id))).length
    if (lost || changed) ok = false
    console.log(`${table}: ${rows.length} in the old project, ${missing.length} copied now, ${rows.length - lost} of ${rows.length} are in the new one${changed ? `, ${changed} differ` : ''}`)
  }
  console.log(ok ? '\nEverything was copied and checked. The old project was not changed.' : '\nSomething is missing or different. Nothing was removed from the old project; run this again.')
  if (!ok) process.exitCode = 1
}

main().catch((e) => { console.error(`\nStopped: ${e.message}`); process.exitCode = 1 }).finally(() => input.close())
