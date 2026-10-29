import { useState, type FormEvent, type ReactNode } from 'react'
import { STAGES, type StageKey } from '../stages'
import { WORK_MODES, type ApplicationInput, type WorkMode } from '../types'

interface Props {
  initial: ApplicationInput
  onSubmit: (values: ApplicationInput) => Promise<void>
  submitLabel: string
  showStatus?: boolean
  extraActions?: ReactNode
}

type FormValues = Record<'company' | 'position' | 'location' | 'link' | 'applied_date' | 'account_email' | 'notes', string> & {
  work_mode: WorkMode | ''
  status: StageKey
}

const toForm = (a: ApplicationInput): FormValues => ({
  company: a.company ?? '',
  position: a.position ?? '',
  location: a.location ?? '',
  work_mode: a.work_mode ?? '',
  link: a.link ?? '',
  status: a.status ?? 'applied',
  applied_date: a.applied_date ?? '',
  account_email: a.account_email ?? '',
  notes: a.notes ?? '',
})

export function ApplicationForm({ initial, onSubmit, submitLabel, showStatus, extraActions }: Props) {
  const [values, setValues] = useState(() => toForm(initial))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const set = <K extends keyof FormValues>(key: K) => (e: { target: { value: string } }) =>
    setValues((v) => ({ ...v, [key]: e.target.value as FormValues[K] }))

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      // Empty strings become null on the server.
      const { status, work_mode, ...rest } = values
      await onSubmit({ ...rest, work_mode: work_mode || null, ...(showStatus ? { status } : {}) })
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
          <label htmlFor="f-company">Company *</label>
          <input id="f-company" className="input" required value={values.company} onChange={set('company')} />
        </div>
        <div className="field">
          <label htmlFor="f-position">Position *</label>
          <input id="f-position" className="input" required value={values.position} onChange={set('position')} />
        </div>
        <div className="field">
          <label htmlFor="f-location">Location</label>
          <input id="f-location" className="input" value={values.location} onChange={set('location')} />
        </div>
        <div className="field">
          <label htmlFor="f-mode">Work mode</label>
          <select id="f-mode" className="input" value={values.work_mode} onChange={set('work_mode')}>
            <option value="">—</option>
            {WORK_MODES.map((m) => (
              <option key={m.key} value={m.key}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
        {showStatus && (
          <div className="field">
            <label htmlFor="f-status">Status</label>
            <select id="f-status" className="input" value={values.status} onChange={set('status')}>
              {STAGES.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="field">
          <label htmlFor="f-applied">Date applied</label>
          <input id="f-applied" type="date" className="input" value={values.applied_date} onChange={set('applied_date')} />
        </div>
        <div className="field field--wide">
          <label htmlFor="f-link">Job link</label>
          <input id="f-link" type="url" className="input" placeholder="https://" value={values.link} onChange={set('link')} />
        </div>
        <div className="field field--wide">
          <label htmlFor="f-email">Account email used</label>
          <input id="f-email" type="email" className="input" value={values.account_email} onChange={set('account_email')} />
        </div>
        <div className="field field--wide">
          <label htmlFor="f-notes">Notes</label>
          <textarea id="f-notes" className="input" rows={3} value={values.notes} onChange={set('notes')} />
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
