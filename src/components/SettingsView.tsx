import { useState } from 'react'
import type { Data } from '../lib/useData'
import { invokeProcess } from '../lib/useData'
import { LANGUAGE_OPTIONS, type Strings } from '../lib/i18n'
import { supabase } from '../lib/supabase'

export default function SettingsView({ data, t, email }: { data: Data; t: Strings; email: string }) {
  const [form, setForm] = useState(data.settings)
  const [models, setModels] = useState<{ id: string; name: string }[]>([])
  const [msg, setMsg] = useState<string | null>(null)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    try {
      await data.saveSettings({ ...form, model: form.model.trim(), gemini_api_key: form.gemini_api_key?.trim() || null })
      setMsg(t.saved)
    } catch (err) {
      setMsg(err instanceof Error ? err.message : String(err))
    }
  }

  async function loadModels() {
    setMsg(null)
    try {
      const res = await invokeProcess({ list_models: true })
      setModels(res.models)
    } catch (err) {
      setMsg(err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <section className="settings">
      <form onSubmit={save}>
        <label>
          {t.language}
          <select value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })}>
            {LANGUAGE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label ?? t.languageAuto}</option>)}
          </select>
        </label>
        <label>
          {t.model}
          <input list="models" value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} />
          <datalist id="models">{models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</datalist>
          <button type="button" className="link" onClick={loadModels}>{t.loadModels}</button>
        </label>
        <label>
          {t.apiKey}
          <input type="password" autoComplete="off" value={form.gemini_api_key ?? ''} onChange={(e) => setForm({ ...form, gemini_api_key: e.target.value })} />
          <small>{t.apiKeyHint}</small>
        </label>
        <button className="primary">{t.save}</button>
        {msg && <p className="note">{msg}</p>}
      </form>
      <p className="muted account">{email}</p>
      <button className="ghost" onClick={() => supabase.auth.signOut()}>{t.signOut}</button>
    </section>
  )
}
