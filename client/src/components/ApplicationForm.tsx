import { useState, type FormEvent, type ReactNode } from 'react'
import { STAGES, type StageKey } from '../stages'
import { companyDomain } from '../logos'
import type { ApplicationInput } from '../types'

interface Props {
  initial: ApplicationInput
  onSubmit: (values: ApplicationInput) => Promise<void>
  submitLabel: string
  showStatus?: boolean
  extraActions?: ReactNode
}

type FormValues = Record<'company' | 'position' | 'location' | 'salary' | 'link' | 'applied_date' | 'notes' | 'company_domain', string> & {
  status: StageKey
}

const toForm = (a: ApplicationInput): FormValues => ({
  company: a.company ?? '',
  position: a.position ?? '',
  location: a.location ?? '',
  salary: a.salary ?? '',
  link: a.link ?? '',
  status: a.status ?? 'applied',
  applied_date: a.applied_date ?? '',
  notes: a.notes ?? '',
  company_domain: a.company_domain ?? '',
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
      // Empty strings become null on the server. Work mode isn't a form field, but one detected by
      // autofill is still saved so the table's Remote/Hybrid tags and filter keep working.
      // The logo website is only editable when editing; adding leaves it to the automatic guess.
      const { status, company_domain, ...rest } = values
      await onSubmit({
        ...rest,
        ...(showStatus ? { status } : { company_domain }),
        ...(initial.work_mode ? { work_mode: initial.work_mode } : {}),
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
          <label htmlFor="f-salary">Salary</label>
          <input id="f-salary" className="input" placeholder="$150k – $190k" value={values.salary} onChange={set('salary')} />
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
        {!showStatus && (
          <div className="field field--wide">
            <label htmlFor="f-domain">Company website (for the logo)</label>
            <input
              id="f-domain"
              className="input"
              placeholder={`Auto: ${companyDomain({ company: values.company, link: values.link }) ?? 'none'}`}
              value={values.company_domain}
              onChange={set('company_domain')}
            />
          </div>
        )}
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
