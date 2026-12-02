import { useState, type FormEvent, type ReactNode } from 'react'
import type { ContactInput } from '../types'

interface Props {
  initial: ContactInput
  onSubmit: (values: ContactInput) => Promise<void>
  submitLabel: string
  extraActions?: ReactNode
}

const text = (v: string | null | undefined) => v ?? ''

export function ContactForm({ initial, onSubmit, submitLabel, extraActions }: Props) {
  const [v, setV] = useState({
    company: text(initial.company),
    name: text(initial.name),
    role: text(initial.role),
    link: text(initial.link),
    last_contacted_on: text(initial.last_contacted_on),
    notes: text(initial.notes),
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const set = (key: keyof typeof v) => (e: { target: { value: string } }) => setV((prev) => ({ ...prev, [key]: e.target.value }))

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      // Empty strings become null on the server.
      await onSubmit(v)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="form" onSubmit={handleSubmit}>
      <div className="form__grid">
        <div className="field">
          <label htmlFor="c-company">Company *</label>
          <input id="c-company" className="input" required data-autofocus={!v.company || undefined} value={v.company} onChange={set('company')} />
        </div>
        <div className="field">
          <label htmlFor="c-name">Name *</label>
          <input id="c-name" className="input" required data-autofocus={(!!v.company && !v.name) || undefined} value={v.name} onChange={set('name')} />
        </div>
        <div className="field">
          <label htmlFor="c-role">Role</label>
          <input id="c-role" className="input" placeholder="e.g. Senior SWE, Recruiter" value={v.role} onChange={set('role')} />
        </div>
        <div className="field">
          <label htmlFor="c-last">Last contacted</label>
          <input id="c-last" type="date" className="input" value={v.last_contacted_on} onChange={set('last_contacted_on')} />
        </div>
        <div className="field field--wide">
          <label htmlFor="c-link">Profile link or email</label>
          <input id="c-link" className="input" placeholder="https://linkedin.com/in/… or name@company.com" value={v.link} onChange={set('link')} />
        </div>
        <div className="field field--wide">
          <label htmlFor="c-notes">Notes</label>
          <textarea id="c-notes" className="input" rows={3} value={v.notes} onChange={set('notes')} />
        </div>
      </div>

      {error && <p className="error">{error}</p>}

      <div className="form__actions">
        {extraActions}
        <button type="submit" className="btn btn--primary" disabled={saving}>
          {saving ? 'Saving…' : submitLabel}
        </button>
      </div>
    </form>
  )
}
