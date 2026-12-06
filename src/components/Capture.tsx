import { useEffect, useRef, useState } from 'react'
import type { Data } from '../lib/useData'
import type { Strings } from '../lib/i18n'
import type { Entry } from '../lib/types'
import { Recorder } from '../lib/audio'
import { Icon } from './icons'
import { Button, Spinner, useToast } from './ui'

export default function Capture({ data, t, autoRecord }: { data: Data; t: Strings; autoRecord?: boolean }) {
  const [text, setText] = useState('')
  const [recording, setRecording] = useState(false)
  const [uploading, setUploading] = useState(false)
  const toast = useToast()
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

  const reviews = data.entries.filter((e) => e.status === 'needs_review')
  const recent = data.entries.filter((e) => e.status !== 'needs_review').slice(0, 15)

  return (
    <section className="capture">
      <div className={`composer ${recording ? 'is-recording' : ''}`}>
        <textarea
          ref={area}
          // Only grab focus with a mouse/keyboard; on phones it would pop the keyboard over the app.
          autoFocus={matchMedia('(pointer: fine)').matches}
          rows={4}
          placeholder={recording ? t.recording : uploading ? t.sendingAudio : t.placeholder}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) send() }}
          disabled={recording || uploading}
        />
        <div className="composer-actions">
          <button className={`mic ${recording ? 'on' : ''}`} onClick={toggleRecord} disabled={uploading}
            aria-label={recording ? t.recording : uploading ? t.sendingAudio : t.record} title={t.record}>
            {recording ? <span className="pulse" /> : uploading ? <Spinner size={22} /> : <Icon name="mic" size={26} />}
          </button>
          {recording
            ? <button className="ghost" onClick={() => { recorder.current?.cancel(); setRecording(false) }}>{t.cancel}</button>
            : <button className="primary send" onClick={send} disabled={!text.trim() || uploading}>{t.send}<Icon name="send" size={18} /></button>}
        </div>
      </div>
      {error && <p className="form-error" role="alert"><Icon name="alert" size={18} />{error}</p>}
      {data.outbox.length > 0 && <p className="note">{t.offline} ({data.outbox.length})</p>}

      {reviews.map((e) => <ReviewCard key={e.id} entry={e} data={data} t={t} />)}

      {recent.length > 0 && <h2>{t.recent}</h2>}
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
