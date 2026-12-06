import { useState } from 'react'
import type { Data } from '../lib/useData'
import { invokeProcess } from '../lib/useData'
import { LANGUAGE_OPTIONS, fill, type Strings } from '../lib/i18n'
import { supabase } from '../lib/supabase'
import { Icon } from './icons'
import { Button, PasswordInput, useToast } from './ui'

export default function SettingsView({ data, t, email }: { data: Data; t: Strings; email: string }) {
  const [form, setForm] = useState(data.settings)
  const [models, setModels] = useState<{ id: string; name: string }[]>([])
  const [saving, setSaving] = useState(false)
  const [loadingModels, setLoadingModels] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const toast = useToast()

  const dirty = JSON.stringify(form) !== JSON.stringify(data.settings)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      await data.saveSettings({ ...form, model: form.model.trim(), gemini_api_key: form.gemini_api_key?.trim() || null })
      toast(t.saved)
    } catch (err) {
      toast(err instanceof Error ? err.message : String(err), { kind: 'error' })
    } finally {
      setSaving(false)
    }
  }

  async function loadModels() {
    setLoadingModels(true)
    try {
      const res = await invokeProcess({ list_models: true })
      setModels(res.models)
      toast(fill(t.modelsLoaded, { n: res.models.length }))
    } catch (err) {
      toast(err instanceof Error ? err.message : String(err), { kind: 'error' })
    } finally {
      setLoadingModels(false)
    }
  }

  return (
    <section className="settings">
      <form onSubmit={save}>
        <label className="field">
          <span>{t.language}</span>
          <select value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })}>
            {LANGUAGE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label ?? t.languageAuto}</option>)}
          </select>
        </label>
        <div className="field">
          <label htmlFor="model">{t.model}</label>
          <input id="model" list="models" autoCapitalize="none" autoCorrect="off" spellCheck={false}
            value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} />
          <datalist id="models">{models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</datalist>
          <Button type="button" className="link" loading={loadingModels} onClick={loadModels}>{t.loadModels}</Button>
        </div>
        <div className="field">
          <label htmlFor="api-key">{t.apiKey}</label>
          <PasswordInput id="api-key" autoComplete="off" showLabel={t.showPassword} hideLabel={t.hidePassword}
            value={form.gemini_api_key ?? ''} onChange={(e) => setForm({ ...form, gemini_api_key: e.target.value })} />
          <small className="muted">{t.apiKeyHint}</small>
        </div>
        <Button className="primary wide" loading={saving} disabled={!dirty}>{t.save}</Button>
      </form>
      <div className="account">
        <span className="muted">{email}</span>
        <Button className="ghost" loading={signingOut} onClick={async () => { setSigningOut(true); await supabase.auth.signOut() }}>
          <Icon name="logout" size={18} />{t.signOut}
        </Button>
      </div>
    </section>
  )
}
