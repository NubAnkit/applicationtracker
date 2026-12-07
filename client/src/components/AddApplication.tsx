import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { api } from '../api'
import { formatDay, todayISO } from '../format'
import { useSettings } from '../settingsContext'
import { STAGE_BY_KEY } from '../stages'
import type { Application, ApplicationInput, AutofillResult, SavedLink, SimilarApplication } from '../types'
import { ApplicationForm } from './ApplicationForm'

const SOURCE_LABELS = {
  greenhouse: "Greenhouse's job data",
  jobposting: "the posting's job data",
  'page-title': "the page title (only partial — check it)",
  claude: 'Claude reading the posting',
}

const FIELD_LABELS: Record<string, string> = { company: 'company', position: 'position', location: 'location', work_mode: 'work mode', salary: 'salary' }

// "https://www.linkedin.com/jobs/view/123" → "linkedin.com"
const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

interface Props {
  onCreated: (app: Application) => void
  onToApplyChange?: () => void // a To Apply entry was removed from here
  onOpenApplication?: (id: number) => void // open an existing application instead of planting a duplicate
  // Start from a saved link: prefilled and autofilled as soon as the form opens.
  start?: { url: string; company?: string | null; position?: string | null }
}

// Add form with autofill on top: paste a link and the details are read from the posting (free first).
export function AddApplication({ onCreated, onToApplyChange, onOpenApplication, start }: Props) {
  const [url, setUrl] = useState(start?.url ?? '')
  const [filling, setFilling] = useState(Boolean(start?.url))
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  // Prefilled from Settings; autofill replaces the position when it finds one.
  const settings = useSettings()
  const [initial, setInitial] = useState<ApplicationInput>({
    status: 'applied',
    applied_date: todayISO(),
    position: start?.position ?? settings?.default_position ?? undefined,
    ...(start ? { link: start.url, company: start.company ?? undefined } : {}),
  })
  const [formKey, setFormKey] = useState(0)
  // To Apply entries that look like this job under another link, and which of them were removed here.
  const [lookalikes, setLookalikes] = useState<SavedLink[]>([])
  const [removed, setRemoved] = useState<Set<number>>(new Set())
  // Applications already planted for this job (same link, or same company and title).
  const [planted, setPlanted] = useState<SimilarApplication[]>([])

  // Shows an autofill result in the form. Only uses state setters, so it never changes.
  const applyResult = useCallback((result: AutofillResult, link?: string) => {
    // Remount the form with the found values.
    setInitial((prev) => ({ ...prev, ...result.fields, ...(link ? { link } : {}) }))
    setFormKey((k) => k + 1)
    const found = Object.keys(result.fields).map((f) => FIELD_LABELS[f]).join(', ')
    setNotice({ tone: 'ok', text: `Filled ${found} from ${SOURCE_LABELS[result.source]}. Give it a look before planting.` })
  }, [])

  // Once autofill has run, look for this job among applications already planted and on the To Apply list.
  // Both are only hints: say nothing if a lookup fails.
  const { company, position, link } = initial
  useEffect(() => {
    if (formKey === 0) return
    let current = true
    api.similarApplications({ company, position, link }).then((list) => current && setPlanted(list), () => {})
    if (company && position) api.similarSavedLinks({ company, position, link }).then((list) => current && setLookalikes(list), () => {})
    return () => {
      current = false
    }
  }, [formKey, company, position, link])

  // Opened from a saved link: autofill it straight away ("filling" starts true for this case).
  const startUrl = start?.url
  useEffect(() => {
    if (!startUrl) return
    let current = true
    api
      .autofill({ url: startUrl })
      .then(
        (result) => current && applyResult(result, startUrl),
        (err: Error) => current && setNotice({ tone: 'error', text: err.message }),
      )
      .finally(() => current && setFilling(false))
    return () => {
      current = false
    }
  }, [startUrl, applyResult])

  async function handleFill(e: FormEvent) {
    e.preventDefault()
    setFilling(true)
    setNotice(null)
    setLookalikes([])
    setPlanted([])
    try {
      const target = url.trim()
      applyResult(await api.autofill({ url: target }), target)
    } catch (err) {
      setNotice({ tone: 'error', text: (err as Error).message })
    } finally {
      setFilling(false)
    }
  }

  async function removeLookalike(saved: SavedLink) {
    try {
      await api.deleteSavedLink(saved.id)
      setRemoved((prev) => new Set(prev).add(saved.id))
      onToApplyChange?.()
    } catch (err) {
      setNotice({ tone: 'error', text: (err as Error).message })
    }
  }

  return (
    <>
      <form className="autofill" onSubmit={handleFill}>
        <label htmlFor="autofill-url" className="sr-only">Job link</label>
        <div className="autofill__row">
          <input
            id="autofill-url"
            type="url"
            className="input"
            placeholder="Paste a job link: https://jobs.lever.co/…"
            required
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
          <button type="submit" className="btn" disabled={filling}>
            {filling ? 'Reading…' : 'Fill it in'}
          </button>
        </div>

        {planted.length > 0 && (
          <div className="lookalikes lookalikes--planted" role="status">
            <span>
              {planted.some((a) => a.match === 'link') ? 'You already planted this:' : 'This looks like an application you already have:'}
            </span>
            <ul>
              {planted.map((a) => (
                <li key={a.id}>
                  <span>
                    <strong>{a.company}</strong> · {a.position}
                    <span className="muted">
                      {a.applied_date && ` · applied ${formatDay(a.applied_date)}`} · {STAGE_BY_KEY[a.status]?.label ?? a.status}
                      {a.match === 'title' && ' · different link'}
                    </span>
                  </span>
                  {onOpenApplication && (
                    <button type="button" className="btn btn--small" onClick={() => onOpenApplication(a.id)}>
                      Open it
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        {lookalikes.length > 0 && (
          <div className="lookalikes" role="status">
            <span>Already on your To Apply list under another link:</span>
            <ul>
              {lookalikes.map((l) => (
                <li key={l.id}>
                  <a href={l.url} target="_blank" rel="noreferrer">
                    <strong>{l.company}</strong> · {l.position} ↗
                  </a>
                  <span className="muted"> · {hostOf(l.url)}</span>
                  {removed.has(l.id) ? (
                    <span className="lookalikes__done">Removed ✓</span>
                  ) : (
                    <button type="button" className="btn btn--small" onClick={() => removeLookalike(l)}>
                      Remove from To Apply
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        {notice && <p className={notice.tone === 'error' ? 'error' : 'notice'}>{notice.text}</p>}
      </form>

      <ApplicationForm
        key={formKey}
        initial={initial}
        showStatus
        submitLabel="Plant it 🌱"
        // Postings' "closing dates" are usually just listing expiry, so autofill never adds them as deadlines.
        onSubmit={async (values) => onCreated(await api.createApplication(values))}
      />
    </>
  )
}
