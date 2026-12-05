import { useState, type FormEvent } from 'react'
import { api } from '../api'
import type { Settings } from '../types'

export function SettingsForm({ settings, onSaved }: { settings: Settings; onSaved: (s: Settings) => void }) {
  const [position, setPosition] = useState(settings.default_position ?? '')
  const [interests, setInterests] = useState(settings.interest_keywords ?? '')
  const [excludes, setExcludes] = useState(settings.exclude_keywords ?? '')
  const [locations, setLocations] = useState(settings.target_locations ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      onSaved(
        await api.updateSettings({
          default_position: position,
          interest_keywords: interests,
          exclude_keywords: excludes,
          target_locations: locations,
        }),
      )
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

      <h3 className="settings__section">Job board matching</h3>
      <p className="muted settings__hint">Used when browsing a company's job board in To Apply. Separate terms with commas.</p>
      <div className="form__grid">
        <div className="field field--wide">
          <label htmlFor="s-interests">Roles you want</label>
          <input id="s-interests" className="input" placeholder="software engineer, new grad, early career" value={interests} onChange={(e) => setInterests(e.target.value)} />
        </div>
        <div className="field field--wide">
          <label htmlFor="s-excludes">Skip titles with</label>
          <input id="s-excludes" className="input" placeholder="senior, staff, manager" value={excludes} onChange={(e) => setExcludes(e.target.value)} />
        </div>
        <div className="field field--wide">
          <label htmlFor="s-locations">Locations</label>
          <input id="s-locations" className="input" placeholder="New York, NYC, Remote" value={locations} onChange={(e) => setLocations(e.target.value)} />
        </div>
      </div>
      <p className="muted settings__hint">"Remote" includes US-remote roles. Leave Locations empty to allow anywhere.</p>
      {error && <p className="error">{error}</p>}
      <div className="form__actions">
        <button type="submit" className="btn btn--primary" disabled={saving}>
          {saving ? 'Saving…' : 'Save settings'}
        </button>
      </div>
    </form>
  )
}
