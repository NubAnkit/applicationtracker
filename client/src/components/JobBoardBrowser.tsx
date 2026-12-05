import { useState, type FormEvent } from 'react'
import { api } from '../api'
import { relativeDay } from '../format'
import type { BoardJob, BoardResult } from '../types'

const SOURCE_NAMES = { ashby: 'Ashby', greenhouse: 'Greenhouse', lever: 'Lever' }
const WORKPLACE_LABELS = { remote: 'Remote', hybrid: 'Hybrid', onsite: 'On-site' }

// Why a role was left out, in a few words.
function skipLabel(job: BoardJob): string {
  if (job.skip === 'location') return `Location: ${job.location ?? 'unknown'}`
  if (job.skip === 'title') return 'Skipped title'
  return job.reason ?? 'Not a match'
}

// Paste a company's job board link (Ashby, Greenhouse, Lever) and save the relevant roles to the To Apply list.
export function JobBoardBrowser({ onSaved }: { onSaved: () => void }) {
  const [url, setUrl] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<BoardResult | null>(null)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [saving, setSaving] = useState(false)
  const [savedNote, setSavedNote] = useState<string | null>(null)

  async function browse(e: FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setSavedNote(null)
    try {
      setResult(await api.browseBoard(url.trim()))
      setPicked(new Set())
    } catch (err) {
      setError((err as Error).message)
      setResult(null)
    } finally {
      setLoading(false)
    }
  }

  function toggle(id: string) {
    setPicked((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function savePicked() {
    if (!result) return
    const chosen = result.jobs.filter((j) => picked.has(j.id))
    setSaving(true)
    try {
      const r = await api.saveLinkList(chosen.map((j) => ({ url: j.url, company: result.company, position: j.title })))
      setResult({ ...result, jobs: result.jobs.map((j) => (picked.has(j.id) ? { ...j, saved: true } : j)) })
      setPicked(new Set())
      setSavedNote(`Saved ${r.added} role${r.added === 1 ? '' : 's'} to your list.`)
      onSaved()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  // Drop the ticked roles from these results (not saved anywhere; browsing again brings them back).
  function removePicked() {
    if (!result) return
    setResult({ ...result, jobs: result.jobs.filter((j) => !picked.has(j.id)) })
    setPicked(new Set())
    setSavedNote(null)
  }

  const relevant = result?.jobs.filter((j) => j.relevant) ?? []
  const others = result?.jobs.filter((j) => !j.relevant) ?? []

  const row = (j: BoardJob) => (
    <li key={j.id} className={`board-job ${j.saved || j.applied ? 'board-job--done' : ''}`}>
      <input
        type="checkbox"
        aria-label={`Save ${j.title}`}
        disabled={j.saved || j.applied}
        checked={picked.has(j.id)}
        onChange={() => toggle(j.id)}
      />
      <div className="board-job__main">
        <a href={j.url} target="_blank" rel="noreferrer" className="board-job__title">
          {j.title} ↗
        </a>
        <span className="board-job__meta">
          {[j.team, j.location].filter(Boolean).join(' · ')}
          {j.workplace && <span className="tag">{WORKPLACE_LABELS[j.workplace]}</span>}
          {j.posted && <span> · posted {relativeDay(j.posted)}</span>}
        </span>
        {j.relevant ? j.reason && <span className="board-job__reason">{j.reason}</span> : <span className="board-job__reason">{skipLabel(j)}</span>}
      </div>
      {j.applied ? <span className="board-job__badge">Applied</span> : j.saved && <span className="board-job__badge">Saved</span>}
    </li>
  )

  return (
    <section className="board">
      <h3>Browse a company's job board</h3>
      <form className="seedbag__form" onSubmit={browse}>
        <input
          className="input"
          type="url"
          required
          aria-label="Job board link"
          placeholder="https://jobs.ashbyhq.com/notion · Greenhouse and Lever boards work too"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        <button type="submit" className="btn" disabled={loading}>
          {loading ? 'Reading…' : 'Find roles'}
        </button>
      </form>
      {error && <p className="error">{error}</p>}

      {result && (
        <div className="board__results">
          <div className="board__summary">
            <span>
              <strong>{result.company}</strong>: <strong>{relevant.length}</strong> relevant of {result.total} roles
              <span className="muted"> · {result.ranked === 'claude' ? 'ranked by Claude' : 'matched by keywords'} · via {SOURCE_NAMES[result.source]}</span>
            </span>
            <span className="board__actions">
              <button className="btn btn--small" disabled={picked.size === 0 || saving} onClick={removePicked}>
                {`Remove selected${picked.size ? ` (${picked.size})` : ''}`}
              </button>
              <button className="btn btn--small btn--primary" disabled={picked.size === 0 || saving} onClick={savePicked}>
                {saving ? 'Saving…' : `Save selected${picked.size ? ` (${picked.size})` : ''}`}
              </button>
            </span>
          </div>
          {result.note && <p className="error">{result.note}</p>}
          {savedNote && <p className="notice">{savedNote}</p>}

          {relevant.length ? (
            <ul className="board__list">{relevant.map(row)}</ul>
          ) : (
            <p className="muted">Nothing here matches your interests. You can change them in Settings.</p>
          )}

          {others.length > 0 && (
            <details className="board__others">
              <summary>Show the other {others.length} roles</summary>
              <ul className="board__list">{others.map(row)}</ul>
            </details>
          )}
        </div>
      )}
    </section>
  )
}
