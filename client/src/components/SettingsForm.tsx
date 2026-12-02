import { useState, type FormEvent } from 'react'
import { api } from '../api'
import type { Settings } from '../types'

export function SettingsForm({ settings, onSaved }: { settings: Settings; onSaved: (s: Settings) => void }) {
  const [position, setPosition] = useState(settings.default_position ?? '')
  const [email, setEmail] = useState(settings.default_account_email ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      onSaved(await api.updateSettings({ default_position: position, default_account_email: email }))
    } catch (err) {
      setError((err as Error).message)
      setSaving(false)
    }
  }

  return (
    <form className="form" onSubmit={handleSubmit}>
      <div className="form__grid">
        <div className="field">
          <label htmlFor="s-position">Default position</label>
          <input id="s-position" className="input" placeholder="e.g. SWE" value={position} onChange={(e) => setPosition(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="s-email">Default account email</label>
          <input id="s-email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
      </div>
      <p className="muted settings__hint">Defaults are pre-filled on every new application. Autofill still replaces the position when it finds one.</p>
      {error && <p className="error">{error}</p>}
      <div className="form__actions">
        <button type="submit" className="btn btn--primary" disabled={saving}>
          {saving ? 'Saving…' : 'Save settings'}
        </button>
      </div>
    </form>
  )
}
