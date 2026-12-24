import { useCallback, useEffect, useRef, useState } from 'react'
import { BUCKET, ORGANIZER, SCHEMA, supabase } from './supabase'
import type { Entry, Item, Settings } from './types'

const DEFAULT_SETTINGS: Settings = { language: 'auto', model: 'gemini-flash-latest', gemini_api_key: null }
const OUTBOX = 'braindump.outbox'

interface Outgoing { id: string; text: string }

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
  const [items, setItems] = useState<Item[]>([])
  const [entries, setEntries] = useState<Entry[]>([])
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS)
  const [outbox, setOutbox] = useState<Outgoing[]>(readOutbox)
  const [loaded, setLoaded] = useState(false)
  const inFlight = useRef(new Set<string>())

  const load = useCallback(async () => {
    const [i, e, s] = await Promise.all([
      supabase.from('items').select('*').order('created_at', { ascending: false }),
      supabase.from('entries').select('*').order('created_at', { ascending: false }).limit(50),
      supabase.from('settings').select('language,model,gemini_api_key').maybeSingle(),
    ])
    if (i.data) setItems(i.data)
    if (e.data) setEntries(e.data)
    if (s.data) setSettings(s.data)
    setLoaded(true)
    return e.data ?? []
  }, [])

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
    window.addEventListener('focus', onFocus)
    window.addEventListener('online', onFocus)
    const onVisible = () => document.visibilityState === 'visible' && onFocus()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      supabase.removeChannel(channel)
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('online', onFocus)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [userId, load, retryStuck, flushOutbox])

  const dumpText = useCallback(async (text: string) => {
    const id = crypto.randomUUID()
    const optimistic: Entry = { id, raw_text: text, audio_path: null, status: 'pending', summary: null, review: null, error: null, attempts: 0, created_at: new Date().toISOString(), processed_at: null }
    setEntries((list) => [optimistic, ...list])
    const { error } = await supabase.from('entries').insert({ id, raw_text: text })
    if (error) {
      const list = [...readOutbox(), { id, text }]
      writeOutbox(list)
      setOutbox(list)
      return
    }
    process(id)
  }, [process])

  const dumpAudio = useCallback(async (audio: Blob) => {
    const id = await uploadAudio(userId, audio)
    load()
    process(id)
  }, [userId, load, process])

  const choose = useCallback(async (entryId: string, index: number) => {
    setEntries((list) => list.map((e) => (e.id === entryId ? { ...e, status: 'processing' } : e)))
    try { await invokeProcess({ entry_id: entryId, choose: index }) } finally { load() }
  }, [load])

  const updateItem = useCallback(async (id: string, patch: Partial<Item>) => {
    setItems((list) => list.map((i) => (i.id === id ? { ...i, ...patch } : i)))
    await supabase.from('items').update(patch).eq('id', id)
  }, [])

  const setStatus = useCallback((id: string, status: Item['status']) =>
    updateItem(id, { status, completed_at: status === 'open' ? null : new Date().toISOString() }), [updateItem])

  const deleteItem = useCallback(async (id: string) => {
    setItems((list) => list.filter((i) => i.id !== id && i.parent_id !== id))
    await supabase.from('items').delete().eq('id', id)
  }, [])

  const addStep = useCallback(async (parent: Item, title: string) => {
    const { data, error } = await supabase.from('items')
      .insert({ parent_id: parent.id, title }).select('*').single()
    if (error) throw error
    if (data) setItems((list) => [data, ...list])
  }, [])

  const deleteEntry = useCallback(async (id: string) => {
    setEntries((list) => list.filter((e) => e.id !== id))
    await supabase.from('entries').delete().eq('id', id)
  }, [])

  /** Permanently deletes these items (and, by cascade, anything under them). */
  const deleteItems = useCallback(async (ids: string[]) => {
    if (!ids.length) return
    const gone = new Set(ids)
    setItems((list) => list.filter((i) => !gone.has(i.id) && !(i.parent_id && gone.has(i.parent_id))))
    const { error } = await supabase.from('items').delete().in('id', ids)
    if (error) { load(); throw error }
  }, [load])

  /** Erases every finished or failed dump (anything still waiting or needing a choice stays), with any leftover audio. */
  const clearDumps = useCallback(async () => {
    const audio = entries.filter((e) => (e.status === 'done' || e.status === 'error') && e.audio_path).map((e) => e.audio_path!)
    setEntries((list) => list.filter((e) => e.status !== 'done' && e.status !== 'error'))
    const { error } = await supabase.from('entries').delete().in('status', ['done', 'error'])
    if (audio.length) await supabase.storage.from(BUCKET).remove(audio)
    if (error) { load(); throw error }
  }, [entries, load])

  const saveSettings = useCallback(async (next: Settings) => {
    setSettings(next)
    const { error } = await supabase.from('settings').upsert({ user_id: userId, ...next })
    if (error) throw error
  }, [userId])

  return {
    loaded, items, entries, settings, outbox,
    dumpText, dumpAudio, choose, process, updateItem, setStatus, deleteItem, addStep, deleteEntry, deleteItems, clearDumps, saveSettings,
  }
}

export type Data = ReturnType<typeof useData>
