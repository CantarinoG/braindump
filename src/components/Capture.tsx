import { useEffect, useRef, useState } from 'react'
import type { Data } from '../lib/useData'
import type { Strings } from '../lib/i18n'
import type { Entry } from '../lib/types'
import { Recorder } from '../lib/audio'
import { Icon } from './icons'
import { Button, ClearButton, Spinner, useToast } from './ui'

export default function Capture({ data, t, autoRecord }: { data: Data; t: Strings; autoRecord?: boolean }) {
  const [text, setText] = useState('')
  const [recording, setRecording] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [holding, setHolding] = useState(false)
  const [cancelling, setCancelling] = useState(false) // holding, and swiped up far enough to cancel on release
  const toast = useToast()
  const [error, setError] = useState<string | null>(null)
  const recorder = useRef<Recorder | null>(null)
  const area = useRef<HTMLTextAreaElement>(null)

  useEffect(() => { if (autoRecord) startRecording() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  function send() {
    const value = text.trim()
    if (!value) return
    setText('')
    data.dumpText(value)
    area.current?.focus()
  }

  // The mic works two ways: tap to start and tap again to stop, or hold it down and let go to send.
  const HOLD_MS = 400
  const starting = useRef(false)
  const live = useRef(false) // recording right now (state can be stale inside pointer handlers)
  const pressedAt = useRef<number | null>(null) // set while the press that started this recording is down
  const pressY = useRef(0)
  const SWIPE_CANCEL_PX = 70

  async function startRecording() {
    setError(null)
    starting.current = true
    try {
      recorder.current = new Recorder()
      await recorder.current.start()
      live.current = true
      setRecording(true)
      if (pressedAt.current !== null) setHolding(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      starting.current = false
    }
  }

  async function stopAndSend() {
    live.current = false
    setRecording(false)
    setHolding(false)
    setUploading(true)
    try {
      const audio = await recorder.current!.stop()
      await data.dumpAudio(audio)
      toast(t.sent)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setUploading(false)
    }
  }

  function cancelRecording() {
    recorder.current?.cancel()
    live.current = false
    setRecording(false)
    setHolding(false)
    setCancelling(false)
  }

  function toggleRecord() {
    if (live.current) stopAndSend()
    else if (!starting.current) startRecording()
  }

  function micDown(e: React.PointerEvent<HTMLButtonElement>) {
    if (e.button !== 0 || uploading || starting.current) return
    e.preventDefault()
    if (live.current) return void stopAndSend() // second tap of tap-to-toggle
    try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* still works, just without capture */ } // keep getting the release if the finger slides off
    pressedAt.current = Date.now()
    pressY.current = e.clientY
    startRecording()
  }

  function micMove(e: React.PointerEvent) {
    if (pressedAt.current === null) return
    setCancelling(pressY.current - e.clientY > SWIPE_CANCEL_PX)
  }

  function micUp(e: React.PointerEvent) {
    const at = pressedAt.current
    pressedAt.current = null
    if (at === null) return
    if (pressY.current - e.clientY > SWIPE_CANCEL_PX) {
      cancelRecording()
      toast(t.canceled)
      return
    }
    // Let go after holding: send. A quick tap (or letting go while the mic is still starting,
    // e.g. behind the permission prompt) leaves it recording until the next tap.
    if (live.current && Date.now() - at >= HOLD_MS) stopAndSend()
    else setHolding(false)
  }


  const reviews = data.entries.filter((e) => e.status === 'needs_review')
  const recent = data.entries.filter((e) => e.status !== 'needs_review').slice(0, 15)

  return (
    <section className="capture">
      <div className={`composer ${recording ? 'is-recording' : ''} ${cancelling ? 'is-cancelling' : ''}`}>
        <textarea
          ref={area}
          // Only grab focus with a mouse/keyboard; on phones it would pop the keyboard over the app.
          autoFocus={matchMedia('(pointer: fine)').matches}
          rows={4}
          placeholder={recording ? (cancelling ? t.releaseToCancel : holding ? t.holding : t.recording) : uploading ? t.sendingAudio : t.placeholder}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) send() }}
          disabled={recording || uploading}
        />
        <div className="composer-actions">
          <button className={`mic ${recording ? 'on' : ''} ${cancelling ? 'cancelling' : ''}`} disabled={uploading}
            onPointerDown={micDown} onPointerMove={micMove} onPointerUp={micUp} onPointerCancel={micUp}
            onClick={(e) => { if (e.detail === 0) toggleRecord() /* keyboard */ }}
            onContextMenu={(e) => e.preventDefault()}
            aria-label={recording ? t.recording : uploading ? t.sendingAudio : t.record} title={t.record}>
            {recording ? <span className="pulse" /> : uploading ? <Spinner size={22} /> : <Icon name="mic" size={26} />}
          </button>
          {recording && holding
            ? <span className={`hold-hint ${cancelling ? 'cancelling' : ''}`}><Icon name="up" size={16} />{cancelling ? t.releaseToCancel : t.swipeToCancel}</span>
            : recording
            ? <button className="ghost" onClick={cancelRecording}>{t.cancel}</button>
            : <button className="primary send" onClick={send} disabled={!text.trim() || uploading}>{t.send}<Icon name="send" size={18} /></button>}
        </div>
      </div>
      {error && <p className="form-error" role="alert"><Icon name="alert" size={18} />{error}</p>}
      {data.outbox.length > 0 && <p className="note">{t.offline} ({data.outbox.length})</p>}

      {reviews.map((e) => <ReviewCard key={e.id} entry={e} data={data} t={t} />)}

      {recent.length > 0 && (
        <div className="section-head">
          <h2>{t.recent}</h2>
          {recent.some((e) => e.status === 'done' || e.status === 'error') && (
            <ClearButton label={t.clearDumps} confirm={t.clearConfirm} done={t.cleared} run={data.clearDumps} />
          )}
        </div>
      )}
      <ul className="entries">
        {recent.map((e) => (
          <li key={e.id} className={`entry ${e.status}`}>
            <p className="raw">{e.raw_text ?? <span className="audio-tag"><Icon name="mic" size={14} />{t.record}</span>}</p>
            <p className="result">
              {e.status === 'done' && <><Icon name="check" size={16} /> {e.summary}</>}
              {(e.status === 'pending' || e.status === 'processing') && (
                <span className="muted working"><Spinner size={14} />{e.status === 'pending' ? t.pending : t.processing}</span>
              )}
              {e.status === 'error' && (
                <>
                  <span className="error"><Icon name="alert" size={16} /> {t.failed}: {e.error}</span>{' '}
                  <button className="link" onClick={() => data.process(e.id)}>{t.retry}</button>
                </>
              )}
            </p>
          </li>
        ))}
      </ul>
    </section>
  )
}

function ReviewCard({ entry, data, t }: { entry: Entry; data: Data; t: Strings }) {
  const [picked, setPicked] = useState<number | null>(null)
  const toast = useToast()
  async function pick(i: number) {
    setPicked(i)
    try { await data.choose(entry.id, i); toast(entry.review!.options[i].label) }
    catch (e) { toast(e instanceof Error ? e.message : String(e), { kind: 'error' }); setPicked(null) }
  }
  return (
    <div className="review">
      <p className="label">{t.needsYou}</p>
      <p className="raw">“{entry.raw_text}”</p>
      <p className="question">{entry.review?.question}</p>
      <div className="options">
        {entry.review?.options.map((o, i) => (
          <Button key={i} loading={picked === i} disabled={picked !== null} onClick={() => pick(i)}>{o.label}</Button>
        ))}
        <button className="ghost" disabled={picked !== null} onClick={() => data.deleteEntry(entry.id)}>{t.discard}</button>
      </div>
    </div>
  )
}
