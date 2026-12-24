// Organizes a raw capture (text or voice) into projects and their sub-items using Gemini.
//
// POST { entry_id }                     -> process a pending entry
// POST { entry_id, choose: <index> }    -> apply the option the user picked for an entry in review
// POST { list_models: true }            -> Gemini models usable with the caller's key (for Settings)
//
// Runs with the caller's JWT, so row level security scopes every read and write to that user.

import { createClient, type SupabaseClient as Client } from 'jsr:@supabase/supabase-js@2'
import { encodeBase64 } from 'jsr:@std/encoding@1/base64'

// The project is shared with other apps: braindump's tables are in their own schema.
// deno-lint-ignore no-explicit-any
type SupabaseClient = Client<any, any, any>
const BUCKET = 'braindump-captures'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

// ---------- types ----------

type ActionType = 'create' | 'add_detail' | 'complete' | 'drop' | 'reopen' | 'update'

// What Gemini returns: items are referenced by short refs ("i12") or by temp ids of items created in the same answer.
interface AiAction {
  type: ActionType
  ref?: string | null
  temp_id?: string | null
  parent_ref?: string | null
  project?: string | null
  title?: string | null
  description?: string | null
  detail?: string | null
}

// Stored and applied form: refs replaced by real ids.
interface Action {
  type: ActionType
  item_id?: string | null
  temp_id?: string | null
  parent_id?: string | null // real id, or "temp:<temp_id>"
  project?: string | null // project name to file a new item under (found or created when applying)
  title?: string | null
  description?: string | null
}

interface Review {
  question: string
  options: { label: string; actions: Action[] }[]
}

interface AiResult {
  transcript: string
  summary: string
  confident: boolean
  actions: AiAction[]
  review?: { question: string; options: { label: string; actions: AiAction[] }[] } | null
}

interface ItemRow {
  id: string
  parent_id: string | null
  title: string
  description: string | null
  status: string
  completed_at: string | null
}

// ---------- Gemini ----------

// Overridable for local testing against a mock server.
const GEMINI_BASE = Deno.env.get('GEMINI_BASE_URL') ?? 'https://generativelanguage.googleapis.com'

const LANGUAGES: Record<string, string> = {
  'pt-BR': 'Brazilian Portuguese',
  en: 'English',
  es: 'Spanish',
}

const NO_SPEECH: Record<string, string> = {
  'pt-BR': 'Nenhuma fala reconhecida no áudio, nada foi criado.',
  en: 'No speech recognized in the recording, nothing was created.',
  es: 'No se reconoció ninguna voz en el audio, no se creó nada.',
}

/** True when there are actual words, ignoring markers like "[silence]", "(inaudível)" or "...". */
function hasWords(text: string | null | undefined): boolean {
  const left = (text ?? '').replace(/\[[^\]]*\]|\([^)]*\)/g, ' ').replace(/[^\p{L}\p{N}]+/gu, '')
  return left.length >= 2
}

const actionSchema = {
  type: 'OBJECT',
  // "project" is required so small models can't just leave it out; "" means no project.
  required: ['type', 'project'],
  properties: {
    type: { type: 'STRING', enum: ['create', 'complete', 'drop', 'reopen', 'update'] },
    ref: { type: 'STRING', nullable: true, description: 'Existing item ref (e.g. "i3") or a temp_id created earlier in this answer' },
    temp_id: { type: 'STRING', nullable: true, description: 'For create: an id like "new1" so later actions can reference this new item' },
    project: { type: 'STRING', nullable: true, description: 'For create: name of the project this item belongs to, existing or new; it is found or created automatically. Empty string for standalone items, for projects themselves, and for non-create actions.' },
    parent_ref: { type: 'STRING', nullable: true, description: 'For create: ref or temp_id of a specific item to nest under (e.g. a step of a feature). Not needed when project is set.' },
    title: { type: 'STRING', nullable: true },
    description: { type: 'STRING', nullable: true },
  },
}

const responseSchema = {
  type: 'OBJECT',
  required: ['transcript', 'summary', 'confident', 'actions'],
  properties: {
    transcript: { type: 'STRING' },
    summary: { type: 'STRING' },
    confident: { type: 'BOOLEAN' },
    actions: { type: 'ARRAY', items: actionSchema },
    review: {
      type: 'OBJECT',
      nullable: true,
      required: ['question', 'options'],
      properties: {
        question: { type: 'STRING' },
        options: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            required: ['label', 'actions'],
            properties: { label: { type: 'STRING' }, actions: { type: 'ARRAY', items: actionSchema } },
          },
        },
      },
    },
  },
}

/** The output-language rule. Stated first in the system prompt and again right before the dump: small models drift to English otherwise. */
function languageRule(language: string) {
  return LANGUAGES[language]
    ? `OUTPUT LANGUAGE: ${LANGUAGES[language]}. Write every title, description, summary, question and option label in ${LANGUAGES[language]}, even if the dump or the existing items are in another language (translate). Only the transcript keeps the original language.`
    : 'OUTPUT LANGUAGE: the language of the dump. Write every title, description, summary, question and option label in the same language the user used in this dump, not the language of the instructions or of existing items.'
}

function systemPrompt(language: string) {
  return `${languageRule(language)}

You are the organizer behind "braindump", a zero-friction note app. The user dumps quick, messy thoughts (typed or spoken). You turn each dump into clean, organized changes to their list of items.

How the list works:
- The list is organized in PROJECTS: the big things in the user's life (an app they are building, a trip, a move, work, health, the house). A project holds everything related to it (things to do, ideas, possibilities) as sub-items. There are no types or categories: every item is just an item.
- To put an item inside a project, set "project" to the project's name. If the project exists, use its exact title from the list; match by meaning ("the app", "braindump", "my app" all mean the braindump project if it is the only app). If it does not exist yet, still set "project" to a short name for it (e.g. "Braindump"): the project is created automatically. Never ask whether to create a project.
- Never create a top-level item for something that belongs to a project.
- A small standalone thing that belongs to no project (call the dentist, buy milk) is created at the top level.
- Everything about an item is a sub-item: things to do, ideas, and also information or changes of plans ("the psychiatrist: leave it for next week" -> create "Leave it for next week" with parent_ref = the psychiatrist item). There are no notes.
- Sub-items can have their own sub-items (a feature with its steps): use parent_ref to put something inside a specific existing item.
- Examples: "for braindump I need to fix the login" -> create "Fix the login" with project "Braindump". "There's my project called Braindump; I'd like a desktop app for it" -> create "Create a desktop app" with project "Braindump" (whether or not Braindump exists yet). "the trip to Chile: book the hotel and renew the passport" -> two creates, both with project "Trip to Chile".

Actions you can take:
- create: a new item. Give a short clear title (max ~60 chars; things to do start with a verb), and description (1-2 clean sentences with the useful content, or null if the title says it all). Set project to file it inside a project (see above), or parent_ref to nest it under a specific item. Give temp_id if a later action in this answer refers to it.
- complete: the user says an item is finished/done/achieved. Set ref.
- drop: the user gave up / cancelled / won't do it anymore. Set ref.
- reopen: a done or dropped item is relevant again. Set ref.
- update: rename or rewrite an existing item when the user explicitly corrects it. Set ref plus new title and/or description.

Rules:
- Never duplicate: if the thought matches an existing item, put new sub-items under it (or update it) instead of creating a twin. Match by meaning, not by exact words; the user's wording will vary.
- One dump can contain several thoughts: return one action per thought, in order. SPLIT lists: when the user lists several things ("things to improve: A, B and C", "I need to X, Y and Z"), create one item per thing (each its own item, under the right project), never one item that packs the list into its title or description.
- Never invent facts the user did not say. Remove filler ("oh yeah", "hmm", swearing) and fix grammar.
- Done/dropped items listed as history can still be referenced (e.g. reopen, or add a sub-item after the fact).
- Prefer acting over asking. Only ask when you truly cannot tell what the user means.
- If you are NOT confident (it is unclear which item it refers to, whether it is new or belongs inside another item, or whether something was really finished), set confident=false, return actions=[] and fill review with a short question and 2-4 options. Each option is a short label plus the complete list of actions to apply if picked. Include "create as new" style options when relevant.
- If confident, set review to null.
- summary: one short line, in the output language, saying what you did (e.g. in English: "Added 'buy chips' to Groceries").
- transcript: if the input is audio, a faithful transcription of it; if text, repeat the text.
- If the audio has no intelligible speech (silence, noise, a few unclear sounds), set transcript to "" and actions to [], and do not ask: never invent a thought or create an item about the empty recording.
- Titles are clean rewrites, never a copy of the raw dump.
- ${languageRule(language)}`
}

// Total time for all attempts. Stays well under the platform's wall-clock limit (150 s on the free plan)
// so the entry gets a readable error instead of being killed while "processing".
const GEMINI_BUDGET_MS = 110_000
// One slow model shouldn't eat the whole budget: give up on it and try the next one.
const GEMINI_ATTEMPT_MS = 45_000
// Tried in order after the user's model when it is overloaded (503), out of quota (429) or unavailable.
// Different models have separate capacity and quotas, so the next one usually answers right away.
const FALLBACK_MODELS = (Deno.env.get('GEMINI_FALLBACK_MODELS') ?? 'gemini-flash-lite-latest,gemini-flash-latest')
  .split(',').map((m) => m.trim()).filter(Boolean)

class GeminiError extends Error {
  constructor(message: string, readonly retriable: boolean) {
    super(message)
  }
}

async function callGemini(apiKey: string, model: string, language: string, context: string, parts: unknown[], timeoutMs: number) {
  const body = {
    systemInstruction: { parts: [{ text: systemPrompt(language) }] },
    contents: [
      {
        role: 'user',
        parts: [{ text: `Current items (ref | status | title | description | parent ref):\n${context}\n\nNew dump follows.` }, ...parts,
          { text: `Reminder: ${languageRule(language)}` }],
      },
    ],
    generationConfig: { responseMimeType: 'application/json', responseSchema, temperature: 0.2 },
  }

  const started = Date.now()
  let res: Response
  try {
    res = await fetch(`${GEMINI_BASE}/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    })
  } catch (e) {
    if (e instanceof DOMException && e.name === 'TimeoutError') {
      throw new GeminiError(`${model} didn't answer within ${Math.round(timeoutMs / 1000)} s`, true)
    }
    throw new GeminiError(`${model}: ${e instanceof Error ? e.message : String(e)}`, true)
  }
  console.log(`gemini ${model}: HTTP ${res.status} after ${Date.now() - started} ms`)
  if (!res.ok) {
    const err = await res.text()
    let msg = err.slice(0, 300)
    try { msg = JSON.parse(err).error.message } catch { /* keep raw */ }
    // Overloaded, out of quota, or no such model: another model may work. Bad key or bad request: it won't.
    const retriable = [404, 429, 500, 502, 503, 504].includes(res.status)
    throw new GeminiError(`${model} error ${res.status}: ${msg}`, retriable)
  }
  const data = await res.json()
  const text = data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('')
  if (!text) throw new GeminiError(`${model} returned no content (${data?.candidates?.[0]?.finishReason ?? 'unknown'})`, true)
  return JSON.parse(text) as AiResult
}

/** Tries the user's model, then the fallbacks, until one answers or the time budget runs out. */
async function callGeminiWithFallback(apiKey: string, model: string, language: string, context: string, parts: unknown[]) {
  const deadline = Date.now() + GEMINI_BUDGET_MS
  const models = [...new Set([model, ...FALLBACK_MODELS])]
  const failures: string[] = []
  for (const m of models) {
    const left = deadline - Date.now()
    if (left < 5_000) break
    try {
      return await callGemini(apiKey, m, language, context, parts, Math.min(GEMINI_ATTEMPT_MS, left))
    } catch (e) {
      if (!(e instanceof GeminiError) || !e.retriable) throw e
      console.log(`falling back: ${e.message}`)
      failures.push(e.message)
    }
  }
  throw new Error(`Gemini is busy right now, will retry. (${failures.join(' | ')})`)
}

// ---------- context + refs ----------

async function loadItems(db: SupabaseClient) {
  const since = new Date(Date.now() - 45 * 24 * 3600 * 1000).toISOString()
  const { data, error } = await db
    .from('items')
    .select('id,parent_id,title,description,status,completed_at')
    .or(`status.eq.open,completed_at.gte.${since}`)
    .order('created_at', { ascending: true })
    .limit(400)
  if (error) throw error
  const items = (data ?? []) as ItemRow[]
  return { items }
}

function buildContext({ items }: Awaited<ReturnType<typeof loadItems>>) {
  const refOf = new Map<string, string>()
  const idOf = new Map<string, string>()
  items.forEach((it, i) => {
    refOf.set(it.id, `i${i + 1}`)
    idOf.set(`i${i + 1}`, it.id)
  })
  const lines = items.map((it) => {
    const desc = (it.description ?? '').replace(/\s+/g, ' ').slice(0, 160)
    const parent = it.parent_id ? refOf.get(it.parent_id) ?? '' : ''
    return `${refOf.get(it.id)} | ${it.status} | ${it.title} | ${desc} | ${parent}`
  })
  return { context: lines.join('\n') || '(no items yet)', idOf }
}

const MAX_TITLE = 80

/**
 * Titles should be ~60 chars. Small models sometimes run on and append junk, which they then copy into
 * later titles because existing items are part of the prompt, so cut long ones at a word boundary.
 */
// The model talking to itself inside a field ("…atualI am sorry, but I will make the title concise…").
const META_TALK = /\b(I am sorry|I'm sorry|I apologi[sz]e|as requested|I will make|I'll make|Here is|Here's the|Note:)/i

/** Cuts the junk small models sometimes append to a field: glued-on text and comments about the task. */
function stripRunOn(text: string): string {
  let t = text
  const meta = t.search(META_TALK)
  if (meta > 8) t = t.slice(0, meta)
  // A lowercase letter glued to a one-letter capital word ("atualI am") marks where a second sentence was
  // stuck on. Needs the space so names like YouTube or iPhone survive.
  const glued = t.search(/[a-zà-ÿ][A-ZÀ-Ý] /)
  if (glued > 8) t = t.slice(0, glued + 1)
  return t.replace(/[\s,;:.-]+$/, '').trim()
}

function clampTitle(title: string | null | undefined): string | null {
  const t = title ? stripRunOn(title.trim().replace(/\s+/g, ' ')) : ''
  if (!t) return null
  if (t.length <= MAX_TITLE) return t
  const cut = t.slice(0, MAX_TITLE)
  const space = cut.lastIndexOf(' ')
  return `${(space > 40 ? cut.slice(0, space) : cut).replace(/[\s,;:.-]+$/, '')}…`
}

/** Loose key for matching project names: case, accents and spacing don't matter. */
function projectKey(name: string) {
  return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
}

function normalize(a: AiAction, idOf: Map<string, string>, temps: Set<string>, said: string): Action | null {
  const resolve = (ref?: string | null) => {
    if (!ref) return null
    if (idOf.has(ref)) return idOf.get(ref)!
    if (temps.has(ref)) return `temp:${ref}`
    return null
  }
  const title = clampTitle(a.title)
  if (a.type === 'create') {
    if (!title) return null
    if (a.temp_id) temps.add(a.temp_id)
    const parent_id = resolve(a.parent_ref)
    const project = parent_id ? null : clampTitle(a.project)
    // A project's own create sometimes names itself as its project: that just means top level.
    const ownProject = project && projectKey(project) === projectKey(title)
    return { type: 'create', temp_id: a.temp_id ?? null, parent_id, project: ownProject ? null : project, title, description: a.description ? stripRunOn(a.description) || null : null }
  }
  const itemId = resolve(a.ref)
  if (!itemId) return null
  // There are no notes anymore; if a model still sends one, file it as a sub-item of that item.
  // Its text may be missing: fall back to what it did write, or to the user's own words.
  if (a.type === 'add_detail') {
    const text = clampTitle(a.detail || a.description || a.title || said)
    return text ? { type: 'create', temp_id: null, parent_id: itemId, project: null, title: text, description: null } : null
  }
  return { type: a.type, item_id: itemId, title, description: a.description ? stripRunOn(a.description) || null : null }
}

/** The one open top-level item the dump names (e.g. "no braindump, ..."), if exactly one is named. */
function mentionedProject(items: ItemRow[], text: string) {
  const said = ` ${projectKey(text)} `
  const hits = items.filter((i) => {
    if (i.status !== 'open' || i.parent_id) return false
    const key = projectKey(i.title)
    return key.length >= 4 && said.includes(` ${key} `)
  })
  return hits.length === 1 ? hits[0] : null
}

/**
 * Safety net for models that ignore the project field: new loose items go into the project the user named.
 * Only applies when the model placed nothing at all; skips the project's own create.
 */
function fileUnder(actions: Action[], project: ItemRow | null) {
  if (!project) return actions
  // If the model placed anything itself, it is handling projects: trust it (e.g. "X for braindump, and call the dentist").
  if (actions.some((a) => a.type === 'create' && (a.parent_id || a.project))) return actions
  return actions.map((a) =>
    a.type === 'create' && !a.parent_id && !a.project && projectKey(a.title ?? '') !== projectKey(project.title)
      ? { ...a, project: project.title }
      : a)
}

function normalizeAll(actions: AiAction[], idOf: Map<string, string>, said = '') {
  const temps = new Set<string>()
  return actions.map((a) => normalize(a, idOf, temps, said)).filter((a): a is Action => a !== null)
}

// ---------- applying ----------

async function applyActions(db: SupabaseClient, entryId: string, actions: Action[]) {
  const temps = new Map<string, string>()
  const real = (id?: string | null) => (id?.startsWith('temp:') ? temps.get(id.slice(5)) ?? null : id ?? null)
  const now = new Date().toISOString()

  // Open top-level items by name, so "project" names resolve to existing projects (or ones created just now).
  const { data: tops, error: topsErr } = await db.from('items').select('id,title').eq('status', 'open').is('parent_id', null)
  if (topsErr) throw topsErr
  const projects = new Map((tops ?? []).map((p) => [projectKey(p.title), p.id as string]))
  async function projectId(name: string) {
    const key = projectKey(name)
    if (projects.has(key)) return projects.get(key)!
    const { data, error } = await db.from('items').insert({ title: name }).select('id').single()
    if (error) throw error
    projects.set(key, data.id)
    return data.id as string
  }

  for (const a of actions) {
    const itemId = real(a.item_id)
    let error
    switch (a.type) {
      case 'create': {
        const parentId = real(a.parent_id) ?? (a.project ? await projectId(a.project) : null)
        // Creating a top-level project that already exists (or was just created for another item): reuse it.
        const existing = !parentId ? projects.get(projectKey(a.title ?? '')) : undefined
        if (existing) {
          if (a.temp_id) temps.set(a.temp_id, existing)
          break
        }
        const res = await db
          .from('items')
          .insert({ title: a.title, description: a.description, parent_id: parentId })
          .select('id')
          .single()
        error = res.error
        if (res.data && a.temp_id) temps.set(a.temp_id, res.data.id)
        if (res.data && !parentId) projects.set(projectKey(a.title ?? ''), res.data.id)
        break
      }
      case 'complete':
      case 'drop':
        ;({ error } = await db.from('items').update({ status: a.type === 'complete' ? 'done' : 'dropped', completed_at: now }).eq('id', itemId))
        break
      case 'reopen':
        ;({ error } = await db.from('items').update({ status: 'open', completed_at: null }).eq('id', itemId))
        break
      case 'update': {
        const patch: Record<string, string> = {}
        if (a.title) patch.title = a.title
        if (a.description) patch.description = a.description
        if (Object.keys(patch).length) ({ error } = await db.from('items').update(patch).eq('id', itemId))
        break
      }
    }
    if (error) throw error
  }
}

// ---------- handlers ----------

async function processEntry(db: SupabaseClient, entryId: string) {
  // Claim the entry so two devices can't process it twice. Stale "processing" rows (crashed runs) can be reclaimed.
  const stale = new Date(Date.now() - 3 * 60 * 1000).toISOString()
  const { data: claimed, error: claimErr } = await db
    .from('entries')
    .update({ status: 'processing', processed_at: new Date().toISOString() })
    .eq('id', entryId)
    .or(`status.in.(pending,error),and(status.eq.processing,processed_at.lt.${stale})`)
    .select('*')
  if (claimErr) throw claimErr
  if (!claimed?.length) return { skipped: true }
  const entry = claimed[0]

  try {
    const { data: settings } = await db.from('settings').select('language,model,gemini_api_key').maybeSingle()
    const apiKey = settings?.gemini_api_key // each user brings their own key; there is no shared one
    if (!apiKey) throw new Error('No Gemini API key: add your free Google AI Studio key in Settings.')
    const model = settings?.model || Deno.env.get('GEMINI_MODEL') || 'gemini-flash-latest'
    const language = settings?.language || 'auto'

    const parts: unknown[] = []
    if (entry.audio_path) {
      const { data: blob, error } = await db.storage.from(BUCKET).download(entry.audio_path)
      if (error || !blob) throw new Error(`Could not load the recording: ${error?.message ?? 'missing'}`)
      const mimeType = (blob.type || 'audio/webm').split(';')[0]
      parts.push({ inlineData: { mimeType, data: encodeBase64(new Uint8Array(await blob.arrayBuffer())) } })
      if (entry.raw_text) parts.push({ text: `Typed together with the audio: ${entry.raw_text}` })
    } else {
      parts.push({ text: entry.raw_text ?? '' })
    }

    const loaded = await loadItems(db)
    const { context, idOf } = buildContext(loaded)
    const ai = await callGeminiWithFallback(apiKey, model, language, context, parts)
    console.log(`actions: ${JSON.stringify(ai.actions)}`)

    // A recording with no recognizable speech (and nothing typed with it) creates nothing,
    // even if the model made something up about the "empty audio".
    if (entry.audio_path && !hasWords(ai.transcript) && !hasWords(entry.raw_text)) {
      await db.storage.from(BUCKET).remove([entry.audio_path])
      const { error: saveErr } = await db.from('entries').update({
        status: 'done', raw_text: null, audio_path: null, review: null, error: null,
        summary: NO_SPEECH[language] ?? NO_SPEECH.en,
        attempts: (entry.attempts ?? 0) + 1, processed_at: new Date().toISOString(),
      }).eq('id', entry.id)
      if (saveErr) throw new Error(`Could not save the result: ${saveErr.message}`)
      return { status: 'done', summary: NO_SPEECH[language] ?? NO_SPEECH.en }
    }

    const project = mentionedProject(loaded.items, `${entry.raw_text ?? ''} ${ai.transcript ?? ''}`)
    const said = (entry.audio_path ? ai.transcript : entry.raw_text) ?? ''
    const actions = fileUnder(normalizeAll(ai.actions ?? [], idOf, said), project)
    const reviewOptions = (ai.review?.options ?? [])
      .map((o) => ({ label: o.label, actions: fileUnder(normalizeAll(o.actions ?? [], idOf, said), project) }))
      .filter((o) => o.actions.length)

    const needsReview = (!ai.confident || actions.length === 0) && reviewOptions.length > 0
    const update: Record<string, unknown> = {
      raw_text: entry.audio_path ? ai.transcript || entry.raw_text : entry.raw_text,
      summary: ai.summary,
      error: null,
      attempts: (entry.attempts ?? 0) + 1,
      processed_at: new Date().toISOString(),
    }

    if (needsReview) {
      update.status = 'needs_review'
      update.review = { question: ai.review!.question, options: reviewOptions } satisfies Review
    } else if (actions.length) {
      await applyActions(db, entry.id, actions)
      update.status = 'done'
    } else if (hasWords(update.raw_text as string)) {
      // Nothing usable came back: keep the thought instead of losing it.
      await applyActions(db, entry.id, [{ type: 'create', title: (update.raw_text as string || 'Note').slice(0, 80), description: null }])
      update.status = 'done'
      update.summary = ai.summary || 'Saved as a note'
    } else {
      update.status = 'done' // nothing said, nothing to save
    }

    if (entry.audio_path) {
      await db.storage.from(BUCKET).remove([entry.audio_path])
      update.audio_path = null
    }
    const { error: saveErr } = await db.from('entries').update(update).eq('id', entry.id)
    if (saveErr) throw new Error(`Could not save the result: ${saveErr.message}`)
    return { status: update.status, summary: update.summary }
  } catch (e) {
    // Supabase errors are plain objects with a message, not Error instances.
    const message = e instanceof Error ? e.message : (e as { message?: string })?.message ?? JSON.stringify(e)
    await db.from('entries').update({ status: 'error', error: message, attempts: (entry.attempts ?? 0) + 1 }).eq('id', entry.id)
    throw e
  }
}

async function chooseOption(db: SupabaseClient, entryId: string, index: number) {
  const { data: entry, error } = await db.from('entries').select('*').eq('id', entryId).eq('status', 'needs_review').maybeSingle()
  if (error) throw error
  if (!entry) return { skipped: true }
  const option = (entry.review as Review | null)?.options?.[index]
  if (!option) throw new Error('Invalid option')
  // Mark first so a double click can't apply it twice.
  const { data: locked } = await db.from('entries').update({ status: 'processing' }).eq('id', entryId).eq('status', 'needs_review').select('id')
  if (!locked?.length) return { skipped: true }
  try {
    await applyActions(db, entryId, option.actions)
  } catch (e) {
    await db.from('entries').update({ status: 'needs_review' }).eq('id', entryId)
    throw e
  }
  await db.from('entries').update({ status: 'done', summary: option.label, review: null }).eq('id', entryId)
  return { status: 'done', summary: option.label }
}

async function listModels(db: SupabaseClient) {
  const { data: settings } = await db.from('settings').select('gemini_api_key').maybeSingle()
  const apiKey = settings?.gemini_api_key // each user brings their own key; there is no shared one
  if (!apiKey) throw new Error('No Gemini API key: add your free Google AI Studio key in Settings.')
  const res = await fetch(`${GEMINI_BASE}/v1beta/models?pageSize=200`, { headers: { 'x-goog-api-key': apiKey } })
  if (!res.ok) throw new Error(`Gemini error ${res.status}`)
  const data = await res.json()
  const models = (data.models ?? [])
    .filter((m: { supportedGenerationMethods?: string[] }) => m.supportedGenerationMethods?.includes('generateContent'))
    .map((m: { name: string; displayName?: string }) => ({ id: m.name.replace(/^models\//, ''), name: m.displayName ?? m.name }))
    .filter((m: { id: string }) => m.id.startsWith('gemini'))
  return { models }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const auth = req.headers.get('Authorization')
    if (!auth) return json({ error: 'Not signed in' }, 401)
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      db: { schema: 'braindump' },
      global: { headers: { Authorization: auth } },
      auth: { persistSession: false },
    })
    const { data: user } = await db.auth.getUser(auth.replace(/^Bearer /, ''))
    if (!user?.user) return json({ error: 'Not signed in' }, 401)

    const { entry_id, choose, list_models } = await req.json()
    if (list_models) return json(await listModels(db))
    if (!entry_id) return json({ error: 'entry_id required' }, 400)
    const result = typeof choose === 'number' ? await chooseOption(db, entry_id, choose) : await processEntry(db, entry_id)
    return json(result)
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : (e as { message?: string })?.message ?? JSON.stringify(e) }, 500)
  }
})
