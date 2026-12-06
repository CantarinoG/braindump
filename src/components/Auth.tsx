import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { strings } from '../lib/i18n'

export default function Auth() {
  const t = strings('auto')
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setMsg(null)
    const { data, error } = mode === 'in'
      ? await supabase.auth.signInWithPassword({ email, password })
      : await supabase.auth.signUp({ email, password, options: { emailRedirectTo: location.href.split('#')[0] } })
    setBusy(false)
    if (error) setMsg(error.message)
    else if (mode === 'up' && !data.session) setMsg(t.checkEmail)
  }

  return (
    <main className="auth">
      <img src="./icon.svg" alt="" width={56} height={56} />
      <h1>braindump</h1>
      <form onSubmit={submit}>
        <input type="email" placeholder={t.email} value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        <input type="password" placeholder={t.password} value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6}
          autoComplete={mode === 'in' ? 'current-password' : 'new-password'} />
        <button className="primary" disabled={busy}>{mode === 'in' ? t.signIn : t.signUp}</button>
      </form>
      {msg && <p className="note">{msg}</p>}
      <button className="link" onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setMsg(null) }}>
        {mode === 'in' ? t.noAccount : t.haveAccount}
      </button>
    </main>
  )
}
