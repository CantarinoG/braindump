import { createContext, useCallback, useContext, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react'
import { Icon } from './icons'

export function Spinner({ size = 18 }: { size?: number }) {
  return <span className="spinner" style={{ width: size, height: size }} role="status" aria-label="…" />
}

/** Button that shows a spinner and blocks clicks while `loading`. */
export function Button({ loading, children, className = '', disabled, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean }) {
  return (
    <button {...rest} className={`${className} ${loading ? 'is-loading' : ''}`} disabled={disabled || loading} aria-busy={loading}>
      {loading && <Spinner size={16} />}
      <span className="btn-label">{children}</span>
    </button>
  )
}

/** Password field with a show/hide toggle. */
export function PasswordInput({ showLabel, hideLabel, ...rest }: InputHTMLAttributes<HTMLInputElement> & { showLabel: string; hideLabel: string }) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="password">
      <input {...rest} type={visible ? 'text' : 'password'} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
      <button type="button" className="reveal" onClick={() => setVisible(!visible)} aria-label={visible ? hideLabel : showLabel} aria-pressed={visible}>
        <Icon name={visible ? 'eyeOff' : 'eye'} size={20} />
      </button>
    </div>
  )
}

// ---------- toasts ----------

interface Toast { id: number; text: string; kind: 'ok' | 'error'; action?: { label: string; run: () => void } }
type Show = (text: string, opts?: { kind?: Toast['kind']; action?: Toast['action'] }) => void

const ToastContext = createContext<Show>(() => {})
export const useToast = () => useContext(ToastContext)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const next = useRef(0)

  const dismiss = useCallback((id: number) => setToasts((list) => list.filter((t) => t.id !== id)), [])

  const show = useCallback<Show>((text, opts = {}) => {
    const id = ++next.current
    setToasts([{ id, text, kind: opts.kind ?? 'ok', action: opts.action }])
    setTimeout(() => dismiss(id), opts.action ? 5000 : 2800)
  }, [dismiss])

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="toast">
            {t.kind === 'error' && <Icon name="alert" size={20} />}
            <span>{t.text}</span>
            {t.action && (
              <button onClick={() => { t.action!.run(); dismiss(t.id) }}>{t.action.label}</button>
            )}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

/** Waits for a change to be saved, then runs `done`; if it couldn't be, says why. */
export function useAttempt() {
  const toast = useToast()
  return (saving: Promise<void>, done?: () => void) => {
    saving.then(done, (e) => toast(e instanceof Error ? e.message : String(e), { kind: 'error' }))
  }
}

/** A destructive "erase everything" button: the first tap arms it, a second tap within 3s runs it. */
export function ClearButton({ label, confirm, done, run }: { label: string; confirm: string; done: string; run: () => Promise<void> }) {
  const [armed, setArmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  async function click() {
    if (!armed) {
      setArmed(true)
      setTimeout(() => setArmed(false), 3000)
      return
    }
    setBusy(true)
    try {
      await run()
      toast(done)
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), { kind: 'error' })
    } finally {
      setBusy(false)
      setArmed(false)
    }
  }
  return (
    <button className={`clear ${armed ? 'bad' : ''}`} onClick={click} disabled={busy}>
      {armed ? confirm : label}
    </button>
  )
}
