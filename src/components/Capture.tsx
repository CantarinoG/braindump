import { useRef, useState } from 'react'
import type { Data } from '../lib/useData'
import type { Mic } from '../lib/useRecorder'
import type { Strings } from '../lib/i18n'
import type { Entry } from '../lib/types'
import { Icon } from './icons'
import { Button, ClearButton, Spinner, useAttempt, useToast } from './ui'

export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

export default function Capture({ data, t, mic }: { data: Data; t: Strings; mic: Mic }) {
  const [text, setText] = useState('')
  const area = useRef<HTMLTextAreaElement>(null)

  function send() {
    const value = text.trim()
    if (!value) return
    setText('')
    data.dumpText(value)
    area.current?.focus()
  }

  const reviews = data.entries.filter((e) => e.status === 'needs_review')
  const recent = data.entries.filter((e) => e.status !== 'needs_review').slice(0, 15)

  return (
    <>
      {mic.recording ? (
        <div className="card bright recording">
          <div className="big" role="timer">{clock(mic.seconds)}</div>
          <p className={mic.cancelling ? 'bad' : 'sub'}>{mic.cancelling ? t.releaseToCancel : mic.holding ? t.letGoToSend : t.tapToSend}</p>
          <button className="btn quiet" onClick={mic.cancel}>{t.cancel}</button>
        </div>
      ) : (
        <div className="card bright composer">
          <textarea
            ref={area}
            // Only grab focus with a mouse/keyboard; on phones it would pop the keyboard over the app.
            autoFocus={matchMedia('(pointer: fine)').matches}
            rows={3}
            aria-label={t.placeholder}
            placeholder={mic.uploading ? t.sendingAudio : t.placeholder}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) send() }}
            disabled={mic.uploading}
          />
          <div className="tools">
            <span className="sub">{t.orTalk}</span>
            <button className="btn main" onClick={send} disabled={!text.trim() || mic.uploading}>{t.send}<Icon name="up" size={18} /></button>
          </div>
        </div>
      )}
      {mic.error && <p className="line bad" role="alert"><Icon name="alert" size={18} />{mic.error}</p>}
      {data.outbox.length > 0 && <p className="line sub">{t.offline} ({data.outbox.length})</p>}

      {reviews.map((e) => <ReviewCard key={e.id} entry={e} data={data} t={t} />)}

      {recent.length > 0 && (
        <div className="section">
          <h2>{t.recent}</h2>
          {recent.some((e) => e.status === 'done' || e.status === 'error') && (
            <ClearButton label={t.clearDumps} confirm={t.clearConfirm} done={t.cleared} run={data.clearDumps} />
          )}
        </div>
      )}
      <ul>
        {recent.map((e) => (
          <li key={e.id} className="entry">
            <p>{e.raw_text ?? <span className="line sub"><Icon name="mic" size={16} />{t.voice}</span>}</p>
            {e.status === 'done' && e.summary && <p className="line sub ok"><Icon name="check" size={18} /><span>{e.summary}</span></p>}
            {(e.status === 'pending' || e.status === 'processing') && (
              <p className="line sub"><Spinner size={16} />{e.status === 'pending' ? t.pending : t.processing}</p>
            )}
            {e.status === 'error' && (
              <p className="line sub bad">
                <Icon name="alert" size={18} /><span>{t.failed}: {e.error}</span>
                <button className="link" disabled={data.offline} onClick={() => data.process(e.id)}>{t.retry}</button>
              </p>
            )}
          </li>
        ))}
      </ul>
    </>
  )
}

function ReviewCard({ entry, data, t }: { entry: Entry; data: Data; t: Strings }) {
  const [picked, setPicked] = useState<number | null>(null)
  const toast = useToast()
  const attempt = useAttempt()
  async function pick(i: number) {
    setPicked(i)
    try { await data.choose(entry.id, i); toast(entry.review!.options[i].label) }
    catch (e) { toast(e instanceof Error ? e.message : String(e), { kind: 'error' }); setPicked(null) }
  }
  return (
    <div className="card bright">
      <p className="sub">“{entry.raw_text}”</p>
      <h2>{entry.review?.question}</h2>
      <div className="stack">
        {entry.review?.options.map((o, i) => (
          <Button key={i} className="btn wide" loading={picked === i} disabled={picked !== null} onClick={() => pick(i)}>{o.label}</Button>
        ))}
        <button className="btn quiet wide" disabled={picked !== null} onClick={() => attempt(data.deleteEntry(entry.id))}>{t.discard}</button>
      </div>
    </div>
  )
}
