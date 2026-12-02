import { useState, type FormEvent } from 'react'
import { api } from '../api'
import type { Settings } from '../types'

export function SettingsForm({ settings, onSaved }: { settings: Settings; onSaved: (s: Settings) => void }) {
  const [position, setPosition] = useState(settings.default_position ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      onSaved(await api.updateSettings({ default_position: position }))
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
      </div>
      <p className="muted settings__hint">Pre-filled on every new application. Autofill still replaces it when it finds the real title.</p>
      {error && <p className="error">{error}</p>}
      <div className="form__actions">
        <button type="submit" className="btn btn--primary" disabled={saving}>
          {saving ? 'Saving…' : 'Save settings'}
        </button>
      </div>
    </form>
  )
}
