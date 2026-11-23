import { useEffect, useState, type FormEvent } from 'react'
import { api } from '../api'
import { formatDay, todayISO } from '../format'
import { useProfile } from '../profileContext'
import type { Application, ApplicationInput } from '../types'
import { ApplicationForm } from './ApplicationForm'

const SOURCE_LABELS = {
  greenhouse: "Greenhouse's job data",
  jobposting: "the posting's job data",
  'page-title': "the page title (only partial — check it)",
  claude: 'Claude reading the posting',
}

const FIELD_LABELS: Record<string, string> = { company: 'company', position: 'position', location: 'location', work_mode: 'work mode' }

type Mode = 'link' | 'text'

// Add form with autofill on top: paste a link (free first), or paste a job description (Claude).
export function AddApplication({ onCreated }: { onCreated: (app: Application) => void }) {
  const [mode, setMode] = useState<Mode>('link')
  const [claudeEnabled, setClaudeEnabled] = useState(false)
  const [url, setUrl] = useState('')
  const [text, setText] = useState('')
  const [filling, setFilling] = useState(false)
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  // Prefilled from this profile's settings; autofill replaces the position when it finds one.
  const profile = useProfile()
  const [initial, setInitial] = useState<ApplicationInput>({
    status: 'applied',
    applied_date: todayISO(),
    position: profile?.default_position ?? undefined,
    account_email: profile?.default_account_email ?? undefined,
  })
  const [formKey, setFormKey] = useState(0)
  const [deadline, setDeadline] = useState<string | null>(null)
  const [addDeadline, setAddDeadline] = useState(true)

  useEffect(() => {
    api.features().then((f) => setClaudeEnabled(f.claude), () => setClaudeEnabled(false))
  }, [])

  async function handleFill(e: FormEvent) {
    e.preventDefault()
    setFilling(true)
    setNotice(null)
    try {
      const result = await api.autofill(mode === 'link' ? { url: url.trim() } : { text })
      // Remount the form with the found values.
      setInitial((prev) => ({ ...prev, ...result.fields, ...(mode === 'link' ? { link: url.trim() } : {}) }))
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
        {claudeEnabled && (
          <div className="autofill__modes" role="tablist" aria-label="Autofill from">
            {(['link', 'text'] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={mode === m}
                className={`autofill__mode ${mode === m ? 'autofill__mode--active' : ''}`}
                onClick={() => {
                  setMode(m)
                  setNotice(null)
                }}
              >
                {m === 'link' ? 'Paste link' : 'Paste description'}
              </button>
            ))}
          </div>
        )}

        {mode === 'link' ? (
          <>
            <label htmlFor="autofill-url" className="sr-only">Job link</label>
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
          </>
        ) : (
          <>
            <label htmlFor="autofill-text">Paste the job description and Claude will fill in the details</label>
            <textarea
              id="autofill-text"
              className="input"
              rows={6}
              required
              placeholder="Copy the whole posting from the job page and paste it here…"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <div className="autofill__row autofill__row--end">
              <button type="submit" className="btn" disabled={filling}>
                {filling ? 'Reading…' : 'Read it with Claude'}
              </button>
            </div>
          </>
        )}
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
