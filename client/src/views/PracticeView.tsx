import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { api } from '../api'
import { StatTile } from '../components/charts'
import { CropIcon } from '../components/CropIcon'
import { DueLabel } from '../components/DueLabel'
import { Modal } from '../components/Modal'
import { Panel } from '../components/Panel'
import { formatDay, pct } from '../format'
import { coachPrompt, computePracticeStats, leetcodeUrl, resultLabel, summarize, type ProblemSummary } from '../practice'
import type { PracticeAttempt, PracticeProblem } from '../types'

export function PracticeView() {
  const [problems, setProblems] = useState<PracticeProblem[]>([])
  const [attempts, setAttempts] = useState<PracticeAttempt[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<number | null>(null)

  const load = () =>
    api.listPractice().then(
      (data) => {
        setProblems(data.problems)
        setAttempts(data.attempts)
        setError(null)
      },
      (e: Error) => setError(e.message),
    )

  useEffect(() => {
    load().finally(() => setLoading(false))
  }, [])

  const summaries = useMemo(() => summarize(problems, attempts), [problems, attempts])
  const stats = useMemo(() => computePracticeStats(summaries), [summaries])
  const due = summaries.filter((s) => s.due).sort((a, b) => a.nextRedo.localeCompare(b.nextRedo))
  const nextUp = summaries.filter((s) => !s.due).sort((a, b) => a.nextRedo.localeCompare(b.nextRedo))[0]
  const byRedo = [...summaries].sort((a, b) => a.nextRedo.localeCompare(b.nextRedo) || a.problem.name.localeCompare(b.problem.name))
  const selected = summaries.find((s) => s.problem.id === selectedId)

  async function toggleGuess(a: PracticeAttempt) {
    const next = a.guess_correct === 1 ? 0 : 1
    setAttempts((list) => list.map((x) => (x.id === a.id ? { ...x, guess_correct: next } : x)))
    try {
      await api.updateAttempt(a.id, { guess_correct: next })
    } catch (e) {
      setAttempts((list) => list.map((x) => (x.id === a.id ? { ...x, guess_correct: a.guess_correct } : x)))
      setError((e as Error).message)
    }
  }

  async function removeAttempt(a: PracticeAttempt) {
    if (!confirm(`Delete the ${formatDay(a.attempted_on)} attempt?`)) return
    try {
      await api.deleteAttempt(a.id)
      await load()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  if (loading) return <Panel title="Practice Plot"><p className="muted">Loading…</p></Panel>

  return (
    <>
      <Panel title="Practice Plot">
        {error && <p className="error">{error}</p>}
        {summaries.length === 0 ? (
          <div className="empty">
            <CropIcon stage="wishlist" size={96} />
            <p className="empty__title">No problems planted yet</p>
            <p>Paste the log lines from your coach chat below to get started.</p>
          </div>
        ) : (
          <>
            <div className="stats">
              <StatTile label="Problems tried" value={String(stats.problems)} detail={`${stats.attempts} attempts`} />
              <StatTile
                label="Pattern spotted"
                value={stats.guessAccuracy === null ? '—' : pct(stats.guessAccuracy)}
                detail={`of ${stats.judgedGuesses} guesses`}
              />
              <StatTile label="Solved alone" value={stats.soloShare === null ? '—' : pct(stats.soloShare)} detail="on the latest try" />
              <StatTile label="Due for a redo" value={String(stats.due)} detail={nextUp && !stats.due ? `next: ${formatDay(nextUp.nextRedo)}` : 'today or earlier'} />
            </div>

            <section className="practice-due">
              <h3>Due for a redo</h3>
              {due.length === 0 ? (
                <p className="muted">
                  Nothing due{nextUp ? ` — next is ${nextUp.problem.name} on ${formatDay(nextUp.nextRedo)}` : ''}.
                </p>
              ) : (
                <ul className="due-list">
                  {due.map((s) => (
                    <li key={s.problem.id}>
                      <CropIcon stage={s.mastery.stage} size={32} title={s.mastery.label} />
                      <div className="due-list__main">
                        <button className="link-button" onClick={() => setSelectedId(s.problem.id)}>
                          {s.problem.name}
                        </button>
                        <span className="muted">
                          Last: {resultLabel(s.last)} on {formatDay(s.last.attempted_on)}
                        </span>
                      </div>
                      <CopyButton text={coachPrompt(s)} />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </Panel>

      {summaries.length > 0 && (
        <Panel title="Problems">
          <table className="crops practice-table">
            <thead>
              <tr>
                <th>Problem</th>
                <th>Topic</th>
                <th>Tries</th>
                <th>Last result</th>
                <th>Pattern</th>
                <th>Next redo</th>
              </tr>
            </thead>
            <tbody>
              {byRedo.map((s) => (
                <tr key={s.problem.id} onClick={() => setSelectedId(s.problem.id)}>
                  <td className="crops__company">
                    <span className="practice-name">
                      <CropIcon stage={s.mastery.stage} size={24} title={s.mastery.label} />
                      <button className="link-button" onClick={() => setSelectedId(s.problem.id)}>
                        {s.problem.name}
                      </button>
                    </span>
                  </td>
                  <td data-label="Topic">{s.problem.topic ?? '—'}</td>
                  <td data-label="Tries">{s.attempts.length}</td>
                  <td data-label="Last">{resultLabel(s.last)}</td>
                  <td data-label="Pattern">
                    <GuessMark value={s.last.guess_correct} />
                  </td>
                  <td data-label="Next redo">
                    <DueLabel day={s.nextRedo} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}

      {stats.byTopic.length > 0 && (
        <Panel title="By topic">
          <p className="chart-subtitle">How often you named the right pattern, per topic.</p>
          <table className="topic-table">
            <thead>
              <tr>
                <th>Topic</th>
                <th>Problems</th>
                <th>Pattern spotted</th>
              </tr>
            </thead>
            <tbody>
              {stats.byTopic.map((t) => (
                <tr key={t.topic}>
                  <td>{t.topic}</td>
                  <td>{t.problems}</td>
                  <td>
                    {t.guessAccuracy === null ? (
                      <span className="muted">—</span>
                    ) : (
                      <span className="meter-cell">
                        <span className="meter" aria-hidden="true">
                          <span className="meter__fill" style={{ width: pct(t.guessAccuracy) }} />
                        </span>
                        {pct(t.guessAccuracy)} <small className="muted">of {t.judged}</small>
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}

      <Panel title="Import from your coach">
        <ImportForm onImported={load} />
      </Panel>

      {selected && (
        <Modal title={selected.problem.name} onClose={() => setSelectedId(null)}>
          <ProblemDetail summary={selected} onToggleGuess={toggleGuess} onDelete={removeAttempt} />
        </Modal>
      )}
    </>
  )
}

function GuessMark({ value }: { value: number | null }) {
  if (value === null) return <span className="muted">—</span>
  return value ? <span className="guess guess--right">✓ right</span> : <span className="guess guess--wrong">✗ missed</span>
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      prompt('Copy this prompt:', text)
    }
  }
  return (
    <button className="btn btn--small" onClick={copy}>
      {copied ? 'Copied ✓' : 'Copy coach prompt'}
    </button>
  )
}

interface DetailProps {
  summary: ProblemSummary
  onToggleGuess: (a: PracticeAttempt) => void
  onDelete: (a: PracticeAttempt) => void
}

function ProblemDetail({ summary: s, onToggleGuess, onDelete }: DetailProps) {
  return (
    <div className="detail">
      <div className="detail__top">
        <CropIcon stage={s.mastery.stage} size={64} title={s.mastery.label} />
        <div className="detail__headline">
          <p className="detail__position">{s.mastery.label}</p>
          <div className="detail__meta">
            <span>
              Next redo: <DueLabel day={s.nextRedo} />
            </span>
            <a href={leetcodeUrl(s.problem.name)} target="_blank" rel="noreferrer">
              Open on LeetCode ↗
            </a>
            <CopyButton text={coachPrompt(s)} />
          </div>
        </div>
      </div>

      <section className="detail__section">
        <h3>Attempts</h3>
        <ol className="attempts">
          {[...s.attempts].reverse().map((a) => (
            <li key={a.id}>
              <div className="attempts__head">
                <strong>{formatDay(a.attempted_on)}</strong>
                <span>{resultLabel(a)}</span>
                <button
                  className="link-button attempts__guess"
                  onClick={() => onToggleGuess(a)}
                  title="Click to flip if the automatic check got it wrong"
                >
                  <GuessMark value={a.guess_correct} />
                </button>
                <button className="btn btn--icon btn--small" onClick={() => onDelete(a)} aria-label={`Delete ${formatDay(a.attempted_on)} attempt`}>
                  ✕
                </button>
              </div>
              <p className="attempts__patterns">
                Guessed <em>{a.guessed_pattern ?? '—'}</em> · actually <em>{a.actual_pattern ?? '—'}</em>
              </p>
              {a.takeaway && <p className="attempts__takeaway">{a.takeaway}</p>}
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}

function ImportForm({ onImported }: { onImported: () => Promise<void> }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setNotice(null)
    try {
      const r = await api.importPractice(text)
      await onImported()
      const parts = [`Added ${r.added} attempt${r.added === 1 ? '' : 's'}`]
      if (r.skipped) parts.push(`skipped ${r.skipped} already imported`)
      if (r.errors.length) parts.push(`${r.errors.length} line${r.errors.length === 1 ? '' : 's'} couldn't be read`)
      setNotice({ tone: r.errors.length ? 'error' : 'ok', text: parts.join(', ') + '.' })
      if (r.added && !r.errors.length) setText('')
    } catch (err) {
      setNotice({ tone: 'error', text: (err as Error).message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="import-form" onSubmit={handleSubmit}>
      <label htmlFor="practice-import">
        Paste log lines from your Claude coach chat, or your whole progress log. Lines already imported are skipped.
      </label>
      <textarea
        id="practice-import"
        className="input"
        rows={5}
        required
        placeholder="| 2026-11-13 | Two Sum | Hashing | Arrays & Hashing (complement lookup) | Hints (2) | … |"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <div className="autofill__row autofill__row--end">
        <button type="submit" className="btn btn--primary" disabled={busy}>
          {busy ? 'Planting…' : 'Import'}
        </button>
      </div>
      {notice && <p className={notice.tone === 'error' ? 'error' : 'notice'}>{notice.text}</p>}
    </form>
  )
}
