import { useEffect, useRef, useState } from 'react'
import type { Data } from '../lib/useData'
import type { Strings } from '../lib/i18n'
import type { Entry } from '../lib/types'
import { Recorder } from '../lib/audio'

export default function Capture({ data, t, autoRecord }: { data: Data; t: Strings; autoRecord?: boolean }) {
  const [text, setText] = useState('')
  const [recording, setRecording] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const recorder = useRef<Recorder | null>(null)
  const area = useRef<HTMLTextAreaElement>(null)

  useEffect(() => { if (autoRecord) toggleRecord() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  function send() {
    const value = text.trim()
    if (!value) return
    setText('')
    data.dumpText(value)
    area.current?.focus()
  }

  async function toggleRecord() {
    setError(null)
    if (!recording) {
      try {
        recorder.current = new Recorder()
        await recorder.current.start()
        setRecording(true)
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e))
      }
      return
    }
    setRecording(false)
    try {
      const audio = await recorder.current!.stop()
      await data.dumpAudio(audio)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  const reviews = data.entries.filter((e) => e.status === 'needs_review')
  const recent = data.entries.filter((e) => e.status !== 'needs_review').slice(0, 15)

  return (
    <section className="capture">
      <div className={`composer ${recording ? 'is-recording' : ''}`}>
        <textarea
          ref={area}
          autoFocus
          rows={4}
          placeholder={recording ? t.recording : t.placeholder}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) send() }}
          disabled={recording}
        />
        <div className="composer-actions">
          <button className={`mic ${recording ? 'on' : ''}`} onClick={toggleRecord} aria-label={recording ? t.recording : t.record} title={t.record}>
            {recording ? <span className="pulse" /> : <MicIcon />}
          </button>
          {recording
            ? <button className="ghost" onClick={() => { recorder.current?.cancel(); setRecording(false) }}>{t.cancel}</button>
            : <button className="primary" onClick={send} disabled={!text.trim()}>{t.send}</button>}
        </div>
      </div>
      {error && <p className="error">{error}</p>}
      {data.outbox.length > 0 && <p className="note">{t.offline} ({data.outbox.length})</p>}

      {reviews.map((e) => <ReviewCard key={e.id} entry={e} data={data} t={t} />)}

      {recent.length > 0 && <h2>{t.recent}</h2>}
      <ul className="entries">
        {recent.map((e) => (
          <li key={e.id} className={`entry ${e.status}`}>
            <p className="raw">{e.raw_text ?? '🎤'}</p>
            <p className="result">
              {e.status === 'done' && <>✓ {e.summary}</>}
              {(e.status === 'pending' || e.status === 'processing') && <span className="muted">{e.status === 'pending' ? t.pending : t.processing}</span>}
              {e.status === 'error' && (
                <>
                  <span className="error">{t.failed}: {e.error}</span>{' '}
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
  return (
    <div className="review">
      <p className="label">{t.needsYou}</p>
      <p className="raw">“{entry.raw_text}”</p>
      <p className="question">{entry.review?.question}</p>
      <div className="options">
        {entry.review?.options.map((o, i) => (
          <button key={i} onClick={() => data.choose(entry.id, i)}>{o.label}</button>
        ))}
        <button className="ghost" onClick={() => data.deleteEntry(entry.id)}>{t.discard}</button>
      </div>
    </div>
  )
}

function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <rect x="9" y="3" width="6" height="12" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </svg>
  )
}
