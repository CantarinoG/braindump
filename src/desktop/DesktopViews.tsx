// The two small windows of the Linux desktop app: the floating recording pill and the quick text box.
// Both are driven by commands from desktop/main.cjs (bound to keys by the user, e.g. in sway).
import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { invokeProcess, uploadAudio } from '../lib/useData'
import { Recorder } from '../lib/audio'
import { strings } from '../lib/i18n'
import { desktop, type DesktopCommand } from '../lib/desktop'
import { Icon } from '../components/icons'
import { Spinner } from '../components/ui'

/** Texts in the language chosen in the app's settings (the desktop's own locale is often just English). */
function useStrings() {
  const [language, setLanguage] = useState('auto')
  useEffect(() => {
    const load = () => supabase.from('settings').select('language').maybeSingle()
      .then(({ data }) => { if (data?.language) setLanguage(data.language) })
    load()
    // Signing in (in the main window) happens after these windows load.
    const { data } = supabase.auth.onAuthStateChange((event) => { if (event === 'SIGNED_IN') load() })
    return () => data.subscription.unsubscribe()
  }, [])
  return strings(language)
}
const HOLD_MS = 400 // a press longer than this is push-to-talk: releasing sends

async function currentUser() {
  const { data } = await supabase.auth.getSession()
  return data.session?.user.id ?? null
}

/** Organizes in the background; the result shows up in the app. Failures are retried by the app later. */
const organize = (entryId: string) => { invokeProcess({ entry_id: entryId }).catch(() => {}) }

type RecState = 'idle' | 'recording' | 'sending' | 'sent' | 'error'

export function RecorderView() {
  const t = useStrings()
  const [state, setState] = useState<RecState>('idle')
  const [holding, setHolding] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [error, setError] = useState('')
  const recorder = useRef<Recorder | null>(null)
  const live = useRef(false)
  const starting = useRef(false)
  const pressedAt = useRef<number | null>(null)
  const stopWhenReady = useRef(false)
  const lastPress = useRef(0)
  const startedAt = useRef(0)

  function report(next: RecState) {
    setState(next)
    desktop!.setRecorderState(next)
  }

  function finish(next: 'sent' | 'error', message = '') {
    setError(message)
    report(next)
    setTimeout(() => report('idle'), next === 'sent' ? 1200 : 4000)
  }

  async function start() {
    starting.current = true
    stopWhenReady.current = false
    setError('')
    try {
      if (!(await currentUser())) return finish('error', t.desktopSignIn)
      recorder.current = new Recorder()
      await recorder.current.start()
      live.current = true
      startedAt.current = Date.now()
      setSeconds(0)
      setHolding(pressedAt.current !== null)
      report('recording')
      if (stopWhenReady.current) stopAndSend()
    } catch (e) {
      finish('error', e instanceof Error ? e.message : String(e))
    } finally {
      starting.current = false
    }
  }

  async function stopAndSend() {
    if (!live.current) return
    live.current = false
    setHolding(false)
    report('sending')
    try {
      const audio = await recorder.current!.stop()
      const userId = await currentUser()
      if (!userId) return finish('error', t.desktopSignIn)
      organize(await uploadAudio(userId, audio))
      finish('sent')
    } catch (e) {
      finish('error', e instanceof Error ? e.message : String(e))
    }
  }

  function cancel() {
    if (!live.current) return
    live.current = false
    recorder.current?.cancel()
    setHolding(false)
    report('idle')
  }

  // Latest handlers for the command listener, which is registered once.
  const handle = useRef<(c: DesktopCommand) => void>(() => {})
  handle.current = (command) => {
    switch (command) {
      case 'press': // bound to a key's press; 'release' to its release
        // Key repeat while still held (repeats keep coming fast; a lost release expires after a second).
        const repeat = pressedAt.current !== null && Date.now() - lastPress.current < 1000
        lastPress.current = Date.now()
        if (repeat) return
        if (live.current) return void stopAndSend() // second tap of tap-to-toggle
        if (starting.current) return
        pressedAt.current = Date.now()
        return void start()
      case 'release': {
        const at = pressedAt.current
        pressedAt.current = null
        setHolding(false)
        if (at === null || Date.now() - at < HOLD_MS) return // a tap: keep recording until the next one
        if (live.current) stopAndSend()
        else if (starting.current) stopWhenReady.current = true
        return
      }
      case 'record': return void (live.current ? stopAndSend() : starting.current ? undefined : start())
      case 'stop': return void stopAndSend()
      case 'cancel': return cancel()
    }
  }
  useEffect(() => desktop!.onCommand((c) => handle.current(c)), [])

  useEffect(() => {
    if (state !== 'recording') return
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - startedAt.current) / 1000)), 250)
    return () => clearInterval(timer)
  }, [state])

  const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
  return (
    <main className={`pill ${state}`}>
      {state === 'recording' && (
        <>
          <span className="rec-dot" />
          <span className="pill-text"><strong>{clock}</strong> {holding ? t.releaseToSend : t.recording}</span>
          <button className="pill-btn send" onClick={stopAndSend} aria-label={t.stop} title={t.stop}><Icon name="send" size={16} /></button>
          <button className="pill-btn" onClick={cancel} aria-label={t.cancel} title={t.cancel}><Icon name="close" size={16} /></button>
        </>
      )}
      {state === 'sending' && <><Spinner size={16} /><span className="pill-text">{t.sendingAudio}</span></>}
      {state === 'sent' && <><Icon name="check" size={18} /><span className="pill-text">{t.sentShort}</span></>}
      {state === 'error' && (
        <>
          <Icon name="alert" size={18} /><span className="pill-text">{error}</span>
          {error === t.desktopSignIn && <button className="pill-btn wide" onClick={() => desktop!.openApp()}>{t.openApp}</button>}
        </>
      )}
    </main>
  )
}

export function QuickView() {
  const t = useStrings()
  const [text, setText] = useState('')
  const [status, setStatus] = useState<'' | 'sending' | 'sent' | string>('')
  const area = useRef<HTMLTextAreaElement>(null)

  useEffect(() => desktop!.onCommand((c) => {
    if (c !== 'focus') return
    setStatus('')
    setTimeout(() => { area.current?.focus(); area.current?.select() }, 30)
  }), [])

  async function send() {
    const value = text.trim()
    if (!value || status === 'sending') return
    setStatus('sending')
    try {
      if (!(await currentUser())) throw new Error(t.desktopSignIn)
      const id = crypto.randomUUID()
      const { error } = await supabase.from('entries').insert({ id, raw_text: value })
      if (error) throw error
      organize(id)
      setText('')
      setStatus('sent')
      setTimeout(() => { desktop!.hide(); setStatus('') }, 600)
    } catch (e) {
      setStatus(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <main className="quick">
      <textarea
        ref={area}
        autoFocus
        rows={3}
        placeholder={t.placeholder}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') desktop!.hide()
          else if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() }
        }}
      />
      <div className="quick-foot">
        {status === 'sending' ? <span className="muted working"><Spinner size={14} />{t.processing}</span>
          : status === 'sent' ? <span className="ok-text"><Icon name="check" size={16} />{t.sentShort}</span>
          : status ? <span className="error"><Icon name="alert" size={16} />{status}</span>
          : <span className="muted">{t.typeHint}</span>}
        <button className="primary" onClick={send} disabled={!text.trim() || status === 'sending'}>{t.send}<Icon name="send" size={16} /></button>
      </div>
    </main>
  )
}
