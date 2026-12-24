import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { authError, fill, strings } from '../lib/i18n'

const MIN_PASSWORD = 8 // same as Habitlock; only checked for new accounts, so older passwords keep working

/** Sign in or create an account. Same screen as Habitlock's. */
export default function Auth() {
  const t = strings('auto')
  const [create, setCreate] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ text: string; ok?: boolean } | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    const address = email.trim()
    if (!address.includes('@')) return setMessage({ text: t.enterEmail })
    if (!password || (create && password.length < MIN_PASSWORD)) return setMessage({ text: create ? t.errWeakPassword : t.enterPassword })
    setBusy(true)
    setMessage(null)
    try {
      const { data, error } = create
        ? await supabase.auth.signUp({ email: address, password, options: { emailRedirectTo: location.href.split('#')[0] } })
        : await supabase.auth.signInWithPassword({ email: address, password })
      if (error) setMessage({ text: authError(t, error.message) })
      else if (create && !data.session) {
        setCreate(false)
        setMessage({ text: fill(t.checkEmailBody, { email: address }), ok: true })
      }
      // On success with a session, App switches screens through onAuthStateChange.
    } catch (err) {
      setMessage({ text: authError(t, err instanceof Error ? err.message : String(err)) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="auth">
      <h1>braindump</h1>
      <form onSubmit={submit} noValidate>
        <label htmlFor="email">{t.email}</label>
        <input id="email" type="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" value={email} onChange={(e) => setEmail(e.target.value)} />
        <label htmlFor="password">{t.password}</label>
        <input id="password" type="password" autoComplete={create ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} />
        {create && <p className="sub">{t.noRecovery}</p>}
        {message && <p className={message.ok ? '' : 'bad'} role="alert">{message.text}</p>}
        <button className="btn main wide" disabled={busy}>{busy ? t.oneMoment : create ? t.signUp : t.signIn}</button>
        <button type="button" className="btn quiet wide" onClick={() => { setCreate(!create); setMessage(null) }}>{create ? t.haveAccount : t.noAccount}</button>
      </form>
    </main>
  )
}
