import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { authError, fill, strings } from '../lib/i18n'
import { Button, PasswordInput } from './ui'
import { Icon, Logo } from './icons'

type Mode = 'in' | 'up' | 'sent'

export default function Auth() {
  const t = strings('auto')
  const [mode, setMode] = useState<Mode>('in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const mismatch = mode === 'up' && confirm.length > 0 && confirm !== password

  function switchMode(next: Mode) {
    setMode(next)
    setError(null)
    setConfirm('')
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (mode === 'up' && password !== confirm) return setError(t.passwordsDontMatch)
    setBusy(true)
    setError(null)
    try {
      const { data, error } = mode === 'in'
        ? await supabase.auth.signInWithPassword({ email: email.trim(), password })
        : await supabase.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: location.href.split('#')[0] } })
      if (error) setError(authError(t, error.message))
      else if (mode === 'up' && !data.session) setMode('sent')
      // On success with a session, App switches screens through onAuthStateChange.
    } catch (err) {
      setError(authError(t, err instanceof Error ? err.message : String(err)))
    } finally {
      setBusy(false)
    }
  }

  if (mode === 'sent') {
    return (
      <main className="auth">
        <div className="auth-card">
          <div className="auth-badge"><Icon name="mail" size={30} /></div>
          <h1>{t.checkEmailTitle}</h1>
          <p className="muted center">{fill(t.checkEmailBody, { email: email.trim() })}</p>
          <button className="primary wide" onClick={() => switchMode('in')}>{t.backToSignIn}</button>
        </div>
      </main>
    )
  }

  return (
    <main className="auth">
      <div className="auth-card">
        <Logo size={64} />
        <h1>braindump</h1>
        <p className="muted center tagline">{t.welcome}</p>

        <form onSubmit={submit}>
          <label className="field">
            <span>{t.email}</span>
            <input id="email" name="email" type="email" inputMode="email" autoComplete="username email"
              autoCapitalize="none" autoCorrect="off" spellCheck={false} required
              value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="field">
            <span>{t.password}</span>
            <PasswordInput key={mode} id="password" name="password" required minLength={6}
              autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
              showLabel={t.showPassword} hideLabel={t.hidePassword}
              value={password} onChange={(e) => setPassword(e.target.value)} />
            {mode === 'up' && <small className="muted">{t.passwordHint}</small>}
          </label>
          {mode === 'up' && (
            <label className="field">
              <span>{t.confirmPassword}</span>
              <PasswordInput id="confirm-password" name="confirm-password" required minLength={6} autoComplete="new-password"
                showLabel={t.showPassword} hideLabel={t.hidePassword} aria-invalid={mismatch}
                value={confirm} onChange={(e) => setConfirm(e.target.value)} />
              {mismatch && <small className="error">{t.passwordsDontMatch}</small>}
            </label>
          )}

          {error && <p className="form-error" role="alert"><Icon name="alert" size={18} />{error}</p>}

          <Button className="primary wide" loading={busy} disabled={mismatch}>
            {mode === 'in' ? t.signIn : t.signUp}
          </Button>
        </form>

        <button className="link" onClick={() => switchMode(mode === 'in' ? 'up' : 'in')}>
          {mode === 'in' ? t.noAccount : t.haveAccount}
        </button>
      </div>
    </main>
  )
}
