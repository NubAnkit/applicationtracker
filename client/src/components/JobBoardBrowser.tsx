import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api } from '../api'
import { relativeDay } from '../format'
import type { BoardJob, BoardResult, SimilarJob } from '../types'

const SOURCE_NAMES = { ashby: 'Ashby', greenhouse: 'Greenhouse', lever: 'Lever' }
const WORKPLACE_LABELS = { remote: 'Remote', hybrid: 'Hybrid', onsite: 'On-site' }

// Why a role was left out, in a few words.
function skipLabel(job: BoardJob): string {
  if (job.skip === 'location') return `Location: ${job.location ?? 'unknown'}`
  if (job.skip === 'title') return 'Skipped title'
  return job.reason ?? 'Not a match'
}

// The last board browsed is kept in this browser, so a reload or tab switch doesn't mean fetching
// and ranking it again. Removed roles stay removed; "Find roles" fetches a fresh copy.
const STORAGE_KEY = 'jobBoard:last'

interface StoredBoard {
  url: string
  result: BoardResult
  fetchedAt: string
}

function loadStored(): StoredBoard | null {
  try {
    const s = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as StoredBoard | null
    return s?.result?.jobs ? s : null
  } catch {
    return null
  }
}

function store(board: StoredBoard | null) {
  try {
    if (board) localStorage.setItem(STORAGE_KEY, JSON.stringify(board))
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Storage full or blocked: the results just won't survive a reload.
  }
}

function ago(iso: string): string {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (min < 1) return 'just now'
  if (min < 60) return `${min} min ago`
  const h = Math.round(min / 60)
  if (h < 24) return `${h} hour${h === 1 ? '' : 's'} ago`
  const d = Math.round(h / 24)
  return `${d} day${d === 1 ? '' : 's'} ago`
}

// "You saved “Software Engineer, Growth (Early Career)” from linkedin.com"
function similarHint(s: SimilarJob): string {
  let site = ''
  try {
    if (s.url) site = ` from ${new URL(s.url).hostname.replace(/^www\./, '')}`
  } catch {
    // Not a full URL: leave the site out.
  }
  return `You ${s.kind === 'applied' ? 'applied to' : 'saved'} “${s.position}”${site}. It may be the same job under another link.`
}

// Paste a company's job board link (Ashby, Greenhouse, Lever) and save the relevant roles to the To Apply list.
export function JobBoardBrowser({ onSaved }: { onSaved: () => void }) {
  const [initial] = useState(loadStored)
  const urlInput = useRef<HTMLInputElement>(null)
  const [url, setUrl] = useState(initial?.url ?? '')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<BoardResult | null>(initial?.result ?? null)
  const [fetchedAt, setFetchedAt] = useState<string | null>(initial?.fetchedAt ?? null)
  const [boardUrl, setBoardUrl] = useState(initial?.url ?? '') // the link these results came from
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [saving, setSaving] = useState(false)
  const [savedNote, setSavedNote] = useState<string | null>(null)

  // Kept results may be out of date on Saved/Applied: ask the server, which is free (no refetch, no Claude).
  useEffect(() => {
    const kept = loadStored()
    if (!kept) return
    let current = true
    api.boardStatus(kept.result.jobs.map((j) => j.url)).then(
      (s) => {
        if (!current) return
        const saved = new Set(s.saved)
        const applied = new Set(s.applied)
        setResult((prev) => prev && { ...prev, jobs: prev.jobs.map((j) => ({ ...j, saved: saved.has(j.url), applied: applied.has(j.url) })) })
      },
      () => {},
    )
    return () => {
      current = false
    }
  }, [])

  // Show new results and keep them for next time.
  function keep(next: BoardResult, at = fetchedAt ?? new Date().toISOString(), from = boardUrl) {
    setResult(next)
    setFetchedAt(at)
    setBoardUrl(from)
    store({ url: from, result: next, fetchedAt: at })
  }

  // Empty the link box and forget the kept link, leaving any results in place.
  function clearLink() {
    setUrl('')
    setBoardUrl('')
    if (result && fetchedAt) store({ url: '', result, fetchedAt })
    urlInput.current?.focus()
  }

  function clear() {
    setResult(null)
    setFetchedAt(null)
    setBoardUrl('')
    setPicked(new Set())
    setSavedNote(null)
    setError(null)
    setUrl('')
    store(null)
  }

  async function browse(e: FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setSavedNote(null)
    try {
      const from = url.trim()
      keep(await api.browseBoard(from), new Date().toISOString(), from)
      setPicked(new Set())
    } catch (err) {
      setError((err as Error).message)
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
      keep({ ...result, jobs: result.jobs.map((j) => (picked.has(j.id) ? { ...j, saved: true } : j)) })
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
    keep({ ...result, jobs: result.jobs.filter((j) => !picked.has(j.id)) })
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
      {j.applied ? (
        <span className="board-job__badge">Applied</span>
      ) : j.saved ? (
        <span className="board-job__badge">Saved</span>
      ) : (
        j.similar && (
          <span className="board-job__badge board-job__badge--maybe" title={similarHint(j.similar)}>
            {j.similar.kind === 'applied' ? 'Maybe applied' : 'Maybe saved'}
          </span>
        )
      )}
    </li>
  )

  return (
    <section className="board">
      <h3>Browse a company's job board</h3>
      <form className="seedbag__form" onSubmit={browse}>
        <span className="board__url">
          <input
            ref={urlInput}
            className="input"
            type="url"
            required
            aria-label="Job board link"
            placeholder="https://jobs.ashbyhq.com/notion · Greenhouse and Lever boards work too"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
          {url && (
            <button type="button" className="board__url-clear" aria-label="Clear link" title="Clear link" onClick={clearLink}>
              ✕
            </button>
          )}
        </span>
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
              <span className="muted"> · {result.ranked === 'claude' ? 'ranked by Claude' : 'matched by keywords'} · via {SOURCE_NAMES[result.source]}
                {fetchedAt && <> · fetched {ago(fetchedAt)}</>}
              </span>{' '}
              <button type="button" className="link-button" onClick={clear}>
                Clear
              </button>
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
