import { useState, type FormEvent, type ReactNode } from 'react'
import {
  CONTACT_CHANNELS,
  CONTACT_RELATIONSHIPS,
  CONTACT_STATUSES,
  type Application,
  type ContactInput,
} from '../types'

interface Props {
  initial: ContactInput
  applications: Application[]
  onSubmit: (values: ContactInput) => Promise<void>
  submitLabel: string
  extraActions?: ReactNode
}

const text = (v: string | null | undefined) => v ?? ''

export function ContactForm({ initial, applications, onSubmit, submitLabel, extraActions }: Props) {
  const [v, setV] = useState({
    name: text(initial.name),
    company: text(initial.company),
    role: text(initial.role),
    relationship: text(initial.relationship),
    channel: text(initial.channel),
    link: text(initial.link),
    status: initial.status ?? 'to_contact',
    last_contacted_on: text(initial.last_contacted_on),
    follow_up_on: text(initial.follow_up_on),
    application_id: initial.application_id ? String(initial.application_id) : '',
    notes: text(initial.notes),
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const set = (key: keyof typeof v) => (e: { target: { value: string } }) => setV((prev) => ({ ...prev, [key]: e.target.value }))
  const sortedApps = [...applications].sort((a, b) => a.company.localeCompare(b.company))

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      // Empty strings become null on the server.
      await onSubmit({
        ...v,
        relationship: (v.relationship || null) as ContactInput['relationship'],
        channel: (v.channel || null) as ContactInput['channel'],
        application_id: v.application_id ? Number(v.application_id) : null,
      })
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
          <label htmlFor="c-relationship">How you know them</label>
          <select id="c-relationship" className="input" value={v.relationship} onChange={set('relationship')}>
            <option value="">—</option>
            {CONTACT_RELATIONSHIPS.map((r) => (
              <option key={r.key} value={r.key}>
                {r.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="c-channel">Channel</label>
          <select id="c-channel" className="input" value={v.channel} onChange={set('channel')}>
            <option value="">—</option>
            {CONTACT_CHANNELS.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="c-status">Status</label>
          <select id="c-status" className="input" value={v.status} onChange={set('status')}>
            {CONTACT_STATUSES.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field field--wide">
          <label htmlFor="c-link">Profile link or email</label>
          <input id="c-link" className="input" placeholder="https://linkedin.com/in/… or name@company.com" value={v.link} onChange={set('link')} />
        </div>
        <div className="field">
          <label htmlFor="c-last">Last contacted</label>
          <input id="c-last" type="date" className="input" value={v.last_contacted_on} onChange={set('last_contacted_on')} />
        </div>
        <div className="field">
          <label htmlFor="c-follow">Follow up on</label>
          <input id="c-follow" type="date" className="input" value={v.follow_up_on} onChange={set('follow_up_on')} />
        </div>
        <div className="field field--wide">
          <label htmlFor="c-app">Related application</label>
          <select id="c-app" className="input" value={v.application_id} onChange={set('application_id')}>
            <option value="">None</option>
            {sortedApps.map((a) => (
              <option key={a.id} value={a.id}>
                {a.company} — {a.position}
              </option>
            ))}
          </select>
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
