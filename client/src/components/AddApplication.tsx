import { useState, type FormEvent } from 'react'
import { api } from '../api'
import { formatDay, todayISO } from '../format'
import type { Application, ApplicationInput } from '../types'
import { ApplicationForm } from './ApplicationForm'

const SOURCE_LABELS = {
  greenhouse: "Greenhouse's job data",
  jobposting: "the posting's job data",
  'page-title': "the page title (only partial — check it)",
}

const FIELD_LABELS: Record<string, string> = { company: 'company', position: 'position', location: 'location', work_mode: 'work mode' }

// Add form with paste-a-link autofill on top.
export function AddApplication({ onCreated }: { onCreated: (app: Application) => void }) {
  const [url, setUrl] = useState('')
  const [filling, setFilling] = useState(false)
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  const [initial, setInitial] = useState<ApplicationInput>({ status: 'applied', applied_date: todayISO() })
  const [formKey, setFormKey] = useState(0)
  const [deadline, setDeadline] = useState<string | null>(null)
  const [addDeadline, setAddDeadline] = useState(true)

  async function handleFill(e: FormEvent) {
    e.preventDefault()
    setFilling(true)
    setNotice(null)
    try {
      const result = await api.autofill(url.trim())
      // Remount the form with the found values.
      setInitial((prev) => ({ ...prev, ...result.fields, link: url.trim() }))
      setFormKey((k) => k + 1)
      setDeadline(result.deadline)
      const found = Object.keys(result.fields).map((f) => FIELD_LABELS[f]).join(', ')
      setNotice({ tone: 'ok', text: `Filled ${found} from ${SOURCE_LABELS[result.source]}. Give it a look before planting.` })
    } catch (err) {
      setNotice({ tone: 'error', text: (err as Error).message })
    } finally {
      setFilling(false)
    }
  }

  return (
    <>
      <form className="autofill" onSubmit={handleFill}>
        <label htmlFor="autofill-url">Paste a job link to fill in the details</label>
        <div className="autofill__row">
          <input
            id="autofill-url"
            type="url"
            className="input"
            placeholder="https://jobs.lever.co/…"
            required
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
          <button type="submit" className="btn" disabled={filling}>
            {filling ? 'Reading…' : 'Fill it in'}
          </button>
        </div>
        {notice && <p className={notice.tone === 'error' ? 'error' : 'notice'}>{notice.text}</p>}
      </form>

      {deadline && (
        <label className="autofill__deadline">
          <input type="checkbox" checked={addDeadline} onChange={(e) => setAddDeadline(e.target.checked)} />
          Also add deadline: application closes {formatDay(deadline)}
        </label>
      )}

      <ApplicationForm
        key={formKey}
        initial={initial}
        showStatus
        submitLabel="Plant it 🌱"
        onSubmit={async (values) => {
          const created = await api.createApplication(values)
          if (deadline && addDeadline) {
            await api.createEvent({ application_id: created.id, type: 'deadline', title: 'Application closes', due_at: deadline })
            onCreated({ ...created, next_due_at: deadline })
          } else {
            onCreated(created)
          }
        }}
      />
    </>
  )
}
