import { useState } from 'react'
import type { Data } from '../lib/useData'
import { invokeProcess } from '../lib/useData'
import { LANGUAGE_OPTIONS, fill, type Strings } from '../lib/i18n'
import { supabase } from '../lib/supabase'
import { Icon } from './icons'
import { Button, PasswordInput, useToast } from './ui'
import { getTheme, setTheme, type Theme } from '../lib/theme'

export default function SettingsView({ data, t, email }: { data: Data; t: Strings; email: string }) {
  const [form, setForm] = useState(data.settings)
  const [models, setModels] = useState<{ id: string; name: string }[]>([])
  const [saving, setSaving] = useState(false)
  const [loadingModels, setLoadingModels] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [theme, pickTheme] = useState<Theme>(getTheme)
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
      setPickerOpen(true)
      toast(fill(t.modelsLoaded, { n: res.models.length }))
    } catch (err) {
      toast(err instanceof Error ? err.message : String(err), { kind: 'error' })
    } finally {
      setLoadingModels(false)
    }
  }

  return (
    <section className="settings">
      {/* Per device and applied right away, so it lives outside the saved form. */}
      <div className="field">
        <span>{t.appearance}</span>
        <div className="segmented" role="radiogroup" aria-label={t.appearance}>
          {(['system', 'light', 'dark'] as const).map((value) => (
            <button key={value} type="button" role="radio" aria-checked={theme === value}
              className={theme === value ? 'on' : ''} onClick={() => { setTheme(value); pickTheme(value) }}>
              {value === 'system' ? t.themeSystem : value === 'light' ? t.themeLight : t.themeDark}
            </button>
          ))}
        </div>
      </div>
      <form onSubmit={save}>
        <label className="field">
          <span>{t.language}</span>
          <select value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })}>
            {LANGUAGE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label ?? t.languageAuto}</option>)}
          </select>
        </label>
        <div className="field">
          <label htmlFor="model">{t.model}</label>
          {/* A plain list instead of <datalist>, which Android's WebView renders as a broken dropdown. */}
          <input id="model" autoCapitalize="none" autoCorrect="off" spellCheck={false}
            value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} />
          {pickerOpen && models.length > 0 && (
            <ul className="model-list" role="listbox" aria-label={t.model}>
              {models.map((m) => {
                const selected = m.id === form.model.trim()
                return (
                  <li key={m.id}>
                    <button type="button" role="option" aria-selected={selected} className={selected ? 'selected' : ''}
                      onClick={() => { setForm({ ...form, model: m.id }); setPickerOpen(false) }}>
                      <span><strong>{m.name}</strong><small>{m.id}</small></span>
                      {selected && <Icon name="check" size={18} />}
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
        <div className="field">
          <label htmlFor="api-key">{t.apiKey}</label>
          <PasswordInput id="api-key" autoComplete="off" showLabel={t.showPassword} hideLabel={t.hidePassword}
            value={form.gemini_api_key ?? ''} onChange={(e) => setForm({ ...form, gemini_api_key: e.target.value })} />
          <small className="muted">
            {t.apiKeyHint}{' '}
            <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">{t.getKey} ↗</a>
          </small>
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
