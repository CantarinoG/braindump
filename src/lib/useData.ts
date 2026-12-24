import { useCallback, useEffect, useRef, useState } from 'react'
import { BUCKET, ORGANIZER, SCHEMA, supabase } from './supabase'
import { readSaved, writeSaved } from './cache'
import { isOffline, strings } from './i18n'
import type { Entry, Item, Settings } from './types'

const DEFAULT_SETTINGS: Settings = { language: 'auto', model: 'gemini-flash-latest', gemini_api_key: null }
const OUTBOX = 'braindump.outbox'
const SLOW_MS = 6000

interface Outgoing { id: string; text: string; at?: string }

const waiting = (o: Outgoing): Entry => ({
  id: o.id, raw_text: o.text, audio_path: null, status: 'pending', summary: null, review: null, error: null, attempts: 0,
  created_at: o.at ?? new Date().toISOString(), processed_at: null,
})

function readOutbox(): Outgoing[] {
  try { return JSON.parse(localStorage.getItem(OUTBOX) ?? '[]') } catch { return [] }
}
function writeOutbox(list: Outgoing[]) {
  try { localStorage.setItem(OUTBOX, JSON.stringify(list)) } catch { /* storage unavailable */ }
}

export async function invokeProcess(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke(ORGANIZER, { body })
  if (error) {
    let message = error.message
    try { message = (await error.context.json()).error ?? message } catch { /* not json */ }
    throw new Error(message)
  }
  return data
}

/** Uploads a recording and creates its entry; returns the entry id (organizing it is up to the caller). */
export async function uploadAudio(userId: string, audio: Blob): Promise<string> {
  const id = crypto.randomUUID()
  const ext = audio.type.includes('wav') ? 'wav' : audio.type.includes('mp4') ? 'm4a' : 'webm'
  const path = `${userId}/${id}.${ext}`
  const up = await supabase.storage.from(BUCKET).upload(path, audio, { contentType: audio.type })
  if (up.error) throw up.error
  const { error } = await supabase.from('entries').insert({ id, audio_path: path })
  if (error) throw error
  return id
}

export function useData(userId: string) {
  const [saved] = useState(() => readSaved(userId))
  const [items, setItems] = useState<Item[]>(saved?.items ?? [])
  const [entries, setEntries] = useState<Entry[]>(saved?.entries ?? [])
  const [settings, setSettings] = useState<Settings>({ ...DEFAULT_SETTINGS, language: saved?.language ?? 'auto' })
  const [outbox, setOutbox] = useState<Outgoing[]>(readOutbox)
  const [savedAt, setSavedAt] = useState(saved?.at ?? null)
  const [fresh, setFresh] = useState(false) // loaded from the server since the app opened
  const [offline, setOffline] = useState(!navigator.onLine)
  const inFlight = useRef(new Set<string>())

  const load = useCallback(async () => {
    // A dead connection can take half a minute to fail; say so sooner. An answer after that clears it.
    const slow = setTimeout(() => setOffline(true), SLOW_MS)
    const [i, e, s] = await Promise.all([
      supabase.from('items').select('*').order('created_at', { ascending: false }),
      supabase.from('entries').select('*').order('created_at', { ascending: false }).limit(50),
      supabase.from('settings').select('language,model,gemini_api_key').maybeSingle(),
    ])
    clearTimeout(slow)
    if (i.data) setItems(i.data)
    if (e.data) setEntries(e.data)
    if (s.data) setSettings(s.data)
    const failed = Boolean(i.error || e.error || s.error)
    setOffline(failed)
    if (!failed) {
      setFresh(true)
      setSavedAt(new Date().toISOString())
    }
    return e.data ?? []
  }, [])

  useEffect(() => {
    if (fresh && savedAt) writeSaved(userId, { at: savedAt, language: settings.language, items, entries })
  }, [userId, fresh, savedAt, settings.language, items, entries])

  /** Turns a failed request into an error to show, in plain words when it was the connection. */
  const problem = useCallback((e: unknown) => {
    const error = e as { message?: string; code?: string }
    if (!isOffline(error)) return new Error(error?.message ?? String(e))
    setOffline(true)
    return new Error(strings(settings.language).needsConnection)
  }, [settings.language])

  /**
   * Shows a change right away and sends it. If it can't be saved, the screen goes back to how it was
   * and this throws, so nothing ever looks saved when it isn't.
   */
  const change = useCallback(async (show: () => void, send: () => PromiseLike<{ error: unknown }>) => {
    if (offline) throw problem({ message: 'network' })
    show()
    const { error } = await send()
    if (!error) return
    setItems(items)
    setEntries(entries)
    load()
    throw problem(error)
  }, [offline, items, entries, load, problem])

  const process = useCallback(async (entryId: string) => {
    if (inFlight.current.has(entryId)) return
    inFlight.current.add(entryId)
    try {
      await invokeProcess({ entry_id: entryId })
    } catch {
      // the function records the error on the entry; realtime/reload shows it
    } finally {
      inFlight.current.delete(entryId)
      load()
    }
  }, [load])

  // Retry anything that never got organized (app closed mid-way, offline, rate limit…).
  const retryStuck = useCallback((list: Entry[]) => {
    const cutoff = Date.now() - 15_000
    for (const e of list) {
      const stuck = e.status === 'pending' || (e.status === 'error' && e.attempts < 5) ||
        (e.status === 'processing' && Date.parse(e.processed_at ?? e.created_at) < Date.now() - 180_000)
      if (stuck && Date.parse(e.created_at) < cutoff) process(e.id)
    }
  }, [process])

  const flushOutbox = useCallback(async () => {
    for (const o of readOutbox()) {
      const { error } = await supabase.from('entries').upsert({ id: o.id, raw_text: o.text }, { onConflict: 'id', ignoreDuplicates: true })
      if (error) return
      const rest = readOutbox().filter((x) => x.id !== o.id)
      writeOutbox(rest)
      setOutbox(rest)
      process(o.id)
    }
  }, [process])

  useEffect(() => {
    load().then(retryStuck)
    flushOutbox()
    const channel = supabase
      .channel(`braindump-${userId}`)
      .on('postgres_changes', { event: '*', schema: SCHEMA, table: 'items' }, () => load())
      .on('postgres_changes', { event: '*', schema: SCHEMA, table: 'entries' }, () => load())
      .subscribe()
    const onFocus = () => { load().then(retryStuck); flushOutbox() }
    const onOffline = () => setOffline(true)
    window.addEventListener('focus', onFocus)
    window.addEventListener('online', onFocus)
    window.addEventListener('offline', onOffline)
    // Back online with an old login: requests only work once it has been renewed.
    const { data: auth } = supabase.auth.onAuthStateChange((event) => { if (event === 'TOKEN_REFRESHED') setTimeout(onFocus) })
    const onVisible = () => document.visibilityState === 'visible' && onFocus()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      supabase.removeChannel(channel)
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('online', onFocus)
      window.removeEventListener('offline', onOffline)
      auth.subscription.unsubscribe()
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [userId, load, retryStuck, flushOutbox])

  // Not every lost connection is announced, nor every return: keep checking until one works.
  useEffect(() => {
    if (!offline) return
    const timer = setInterval(() => { load().then(retryStuck); flushOutbox() }, 15_000)
    return () => clearInterval(timer)
  }, [offline, load, retryStuck, flushOutbox])

  const dumpText = useCallback(async (text: string) => {
    const id = crypto.randomUUID()
    const dump = { id, text, at: new Date().toISOString() }
    // Kept on the device until the server has it, so closing the app meanwhile can't lose it.
    writeOutbox([...readOutbox(), dump])
    if (offline) return setOutbox(readOutbox())
    setEntries((list) => [waiting(dump), ...list])
    const { error } = await supabase.from('entries').upsert({ id, raw_text: text }, { onConflict: 'id', ignoreDuplicates: true })
    if (error) {
      setOutbox(readOutbox())
      if (isOffline(error)) setOffline(true)
      return
    }
    writeOutbox(readOutbox().filter((o) => o.id !== id))
    process(id)
  }, [offline, process])

  const dumpAudio = useCallback(async (audio: Blob) => {
    const id = await uploadAudio(userId, audio)
    load()
    process(id)
  }, [userId, load, process])

  const choose = useCallback(async (entryId: string, index: number) => {
    await change(
      () => setEntries((list) => list.map((e) => (e.id === entryId ? { ...e, status: 'processing' } : e))),
      () => invokeProcess({ entry_id: entryId, choose: index }).then(() => ({ error: null }), (error) => ({ error })),
    )
    load()
  }, [change, load])

  const updateItem = useCallback((id: string, patch: Partial<Item>) => change(
    () => setItems((list) => list.map((i) => (i.id === id ? { ...i, ...patch } : i))),
    () => supabase.from('items').update(patch).eq('id', id),
  ), [change])

  const setStatus = useCallback((id: string, status: Item['status']) =>
    updateItem(id, { status, completed_at: status === 'open' ? null : new Date().toISOString() }), [updateItem])

  const deleteItem = useCallback((id: string) => change(
    () => setItems((list) => list.filter((i) => i.id !== id && i.parent_id !== id)),
    () => supabase.from('items').delete().eq('id', id),
  ), [change])

  const addStep = useCallback(async (parent: Item, title: string) => {
    const { data, error } = await supabase.from('items')
      .insert({ parent_id: parent.id, title }).select('*').single()
    if (error) throw problem(error)
    if (data) setItems((list) => [data, ...list])
  }, [problem])

  const deleteEntry = useCallback((id: string) => change(
    () => setEntries((list) => list.filter((e) => e.id !== id)),
    () => supabase.from('entries').delete().eq('id', id),
  ), [change])

  /** Permanently deletes these items (and, by cascade, anything under them). */
  const deleteItems = useCallback(async (ids: string[]) => {
    if (!ids.length) return
    const gone = new Set(ids)
    await change(
      () => setItems((list) => list.filter((i) => !gone.has(i.id) && !(i.parent_id && gone.has(i.parent_id)))),
      () => supabase.from('items').delete().in('id', ids),
    )
  }, [change])

  /** Erases every finished or failed dump (anything still waiting or needing a choice stays), with any leftover audio. */
  const clearDumps = useCallback(async () => {
    const audio = entries.filter((e) => (e.status === 'done' || e.status === 'error') && e.audio_path).map((e) => e.audio_path!)
    await change(
      () => setEntries((list) => list.filter((e) => e.status !== 'done' && e.status !== 'error')),
      () => supabase.from('entries').delete().in('status', ['done', 'error']),
    )
    if (audio.length) await supabase.storage.from(BUCKET).remove(audio)
  }, [entries, change])

  const saveSettings = useCallback(async (next: Settings) => {
    const { error } = await supabase.from('settings').upsert({ user_id: userId, ...next })
    if (error) throw problem(error)
    setSettings(next)
  }, [userId, problem])

  // Dumps still waiting on this device are listed too, even after reopening the app offline.
  const unsent = outbox.filter((o) => !entries.some((e) => e.id === o.id)).map(waiting).reverse()

  return {
    loaded: fresh || saved !== null, fresh, offline, savedAt, items, entries: [...unsent, ...entries], settings, outbox,
    dumpText, dumpAudio, choose, process, updateItem, setStatus, deleteItem, addStep, deleteEntry, deleteItems, clearDumps, saveSettings,
  }
}

export type Data = ReturnType<typeof useData>
