import { useEffect, useRef, useState } from 'react'
import { Recorder } from './audio'
import type { Data } from './useData'
import type { Strings } from './i18n'
import { useToast } from '../components/ui'

const HOLD_MS = 400
const SWIPE_CANCEL_PX = 70

/**
 * The microphone in the tab bar. It works two ways: tap to start and tap again to send, or hold it
 * down and let go to send (swiping up first cancels).
 */
export function useRecorder(data: Data, t: Strings, onStart: () => void) {
  const [recording, setRecording] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [holding, setHolding] = useState(false)
  const [cancelling, setCancelling] = useState(false) // holding, and swiped up far enough to cancel on release
  const [seconds, setSeconds] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const toast = useToast()
  const recorder = useRef<Recorder | null>(null)
  const starting = useRef(false)
  const live = useRef(false) // recording right now (state can be stale inside pointer handlers)
  const pressedAt = useRef<number | null>(null) // set while the press that started this recording is down
  const pressY = useRef(0)

  useEffect(() => {
    if (!recording) return
    const startedAt = Date.now()
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - startedAt) / 1000)), 250)
    return () => clearInterval(timer)
  }, [recording])

  async function start() {
    // Without a connection it couldn't be sent, and the recording would be lost.
    if (data.offline) { onStart(); return setError(t.voiceOffline) }
    setError(null)
    setSeconds(0)
    starting.current = true
    onStart()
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

  function reset() {
    live.current = false
    setRecording(false)
    setHolding(false)
    setCancelling(false)
  }

  async function send() {
    reset()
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

  function cancel() {
    recorder.current?.cancel()
    reset()
    toast(t.canceled)
  }

  function onPointerDown(e: React.PointerEvent<HTMLButtonElement>) {
    if (e.button !== 0 || uploading || starting.current) return
    e.preventDefault()
    if (live.current) return void send() // second tap of tap-to-toggle
    try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* still works, just without capture */ } // keep getting the release if the finger slides off
    pressedAt.current = Date.now()
    pressY.current = e.clientY
    start()
  }

  function onPointerMove(e: React.PointerEvent) {
    if (pressedAt.current !== null) setCancelling(pressY.current - e.clientY > SWIPE_CANCEL_PX)
  }

  function onPointerUp(e: React.PointerEvent) {
    const at = pressedAt.current
    pressedAt.current = null
    if (at === null) return
    if (live.current && pressY.current - e.clientY > SWIPE_CANCEL_PX) return cancel()
    // Let go after holding: send. A quick tap (or letting go while the mic is still starting,
    // e.g. behind the permission prompt) leaves it recording until the next tap.
    if (live.current && Date.now() - at >= HOLD_MS) return void send()
    setHolding(false)
    setCancelling(false)
  }

  /** Clicks without a pointer: keyboard and screen readers. */
  function onClick(e: React.MouseEvent) {
    if (e.detail !== 0) return
    if (live.current) send()
    else if (!starting.current && !uploading) start()
  }

  return {
    recording, uploading, holding, cancelling, seconds, error, start, cancel,
    button: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp, onClick, onContextMenu: (e: React.MouseEvent) => e.preventDefault() },
  }
}

export type Mic = ReturnType<typeof useRecorder>
