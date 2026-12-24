import { useState } from 'react'
import type { Data } from '../lib/useData'
import { invokeProcess } from '../lib/useData'
import { LANGUAGE_OPTIONS, fill, isOffline, type Strings } from '../lib/i18n'
import { supabase } from '../lib/supabase'
import { Icon } from './icons'
import { Button, PasswordInput, Spinner, useToast } from './ui'

export default function SettingsView({ data, t, email }: { data: Data; t: Strings; email: string }) {
  const [form, setForm] = useState(data.settings)
  const [models, setModels] = useState<{ id: string; name: string }[]>([])
  const [saving, setSaving] = useState(false)
  const [loadingModels, setLoadingModels] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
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

  async function signOut() {
    setSigningOut(true)
    const { error } = await supabase.auth.signOut()
    if (!error) return
    setSigningOut(false)
    toast(isOffline(error) ? t.needsConnection : error.message, { kind: 'error' })
  }

  async function loadModels() {
    setLoadingModels(true)
    try {
      const res = await invokeProcess({ list_models: true })
      setModels(res.models)
      setPickerOpen(true)
      toast(fill(t.modelsLoaded, { n: res.models.length }))
    } catch (err) {
      toast(err instanceof Error ? err.message : String(err), { kind: 'error' })
    } finally {
      setLoadingModels(false)
    }
  }

  return (
    <section>
      {!data.fresh ? (data.offline ? <p className="sub">{t.settingsOffline}</p> : <div className="loading"><Spinner size={28} /></div>) : <form onSubmit={save}>
        <div>
          <label htmlFor="language">{t.language}</label>
          <select id="language" value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })}>
            {LANGUAGE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label ?? t.languageAuto}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="model">{t.model}</label>
          {/* A plain list instead of <datalist>, which Android's WebView renders as a broken dropdown. */}
          <input id="model" autoCapitalize="none" autoCorrect="off" spellCheck={false}
            value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} />
          {pickerOpen && models.length > 0 && (
            <ul className="models" role="listbox" aria-label={t.model}>
              {models.map((m) => {
                const selected = m.id === form.model.trim()
                return (
                  <li key={m.id}>
                    <button type="button" role="option" aria-selected={selected}
                      onClick={() => { setForm({ ...form, model: m.id }); setPickerOpen(false) }}>
                      <span>{m.name}<small className="sub">{m.id}</small></span>
                      {selected && <Icon name="check" size={20} />}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
          {models.length > 0
            ? <Button type="button" className="link" onClick={() => setPickerOpen(!pickerOpen)}>{pickerOpen ? t.hideModels : t.chooseModel}</Button>
            : <Button type="button" className="link" loading={loadingModels} onClick={loadModels}>{t.loadModels}</Button>}
        </div>
        <div>
          <label htmlFor="api-key">{t.apiKey}</label>
          <PasswordInput id="api-key" autoComplete="off" showLabel={t.showPassword} hideLabel={t.hidePassword}
            value={form.gemini_api_key ?? ''} onChange={(e) => setForm({ ...form, gemini_api_key: e.target.value })} />
          <small className="sub">
            {t.apiKeyHint}{' '}
            <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">{t.getKey}</a>
          </small>
        </div>
        <Button className="btn main wide" loading={saving} disabled={!dirty}>{t.save}</Button>
      </form>}
      <div className="account">
        <span className="sub">{email}</span>
        <Button className="btn" loading={signingOut} onClick={signOut}>
          <Icon name="logout" size={18} />{t.signOut}
        </Button>
      </div>
    </section>
  )
}
