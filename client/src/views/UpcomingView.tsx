import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { api } from '../api'
import { ApplicationDetail } from '../components/ApplicationDetail'
import { CropIcon } from '../components/CropIcon'
import { DueLabel } from '../components/DueLabel'
import { Modal } from '../components/Modal'
import { Panel } from '../components/Panel'
import { StatusChip } from '../components/StatusChip'
import { daysSince, daysUntil, todayISO } from '../format'
import type { StageKey } from '../stages'
import { EVENT_TYPES, type AppEvent, type Application, type EventType, type HistoryEntry } from '../types'

type GroupKey = 'overdue' | 'today' | 'week' | 'later' | 'undated'

const GROUPS: { key: GroupKey; title: string; empty?: string }[] = [
  { key: 'overdue', title: 'Overdue' },
  { key: 'today', title: 'Today', empty: 'Nothing due today.' },
  { key: 'week', title: 'This week', empty: 'Nothing else in the next 7 days.' },
  { key: 'later', title: 'Later' },
  { key: 'undated', title: 'No date' },
]

function groupOf(ev: AppEvent): GroupKey {
  if (!ev.due_at) return 'undated'
  const n = daysUntil(ev.due_at)
  if (n < 0) return 'overdue'
  if (n === 0) return 'today'
  return n <= 7 ? 'week' : 'later'
}

// Applications still in progress with no status change for this long, and nothing coming up.
const QUIET_DAYS = 14
const QUIET_STAGES = new Set<StageKey>(['applied', 'oa', 'screen', 'interviewing'])

const typeLabel = (type: EventType) => EVENT_TYPES.find((t) => t.key === type)?.label ?? type

export function UpcomingView() {
  const [apps, setApps] = useState<Application[]>([])
  const [events, setEvents] = useState<AppEvent[]>([])
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<number | null>(null)

  const load = () =>
    Promise.all([api.listApplications(), api.listAllEvents(), api.getAllHistory()]).then(
      ([a, e, h]) => {
        setApps(a)
        setEvents(e)
        setHistory(h)
        setError(null)
      },
      (e: Error) => setError(e.message),
    )

  useEffect(() => {
    load().finally(() => setLoading(false))
  }, [])

  const appById = useMemo(() => new Map(apps.map((a) => [a.id, a])), [apps])

  const { groups, done } = useMemo(() => {
    const byGroup = Object.fromEntries(GROUPS.map((g) => [g.key, [] as AppEvent[]])) as Record<GroupKey, AppEvent[]>
    const finished: AppEvent[] = []
    for (const ev of events) {
      if (!appById.has(ev.application_id)) continue
      if (ev.done) finished.push(ev)
      else byGroup[groupOf(ev)].push(ev)
    }
    for (const list of Object.values(byGroup)) list.sort((a, b) => (a.due_at ?? '').localeCompare(b.due_at ?? ''))
    finished.sort((a, b) => (b.due_at ?? '').localeCompare(a.due_at ?? ''))
    return { groups: byGroup, done: finished }
  }, [events, appById])

  const quiet = useMemo(() => {
    const lastChange = new Map<number, string>()
    for (const h of history) {
      const prev = lastChange.get(h.application_id)
      if (!prev || h.changed_at > prev) lastChange.set(h.application_id, h.changed_at)
    }
    const hasUpcoming = new Set(events.filter((e) => !e.done && e.due_at && daysUntil(e.due_at) >= 0).map((e) => e.application_id))
    return apps
      .filter((a) => QUIET_STAGES.has(a.status) && !hasUpcoming.has(a.id))
      .map((app) => ({ app, days: daysSince(lastChange.get(app.id) ?? app.updated_at) }))
      .filter((q) => q.days >= QUIET_DAYS)
      .sort((a, b) => b.days - a.days)
  }, [apps, events, history])

  async function markRejected(app: Application) {
    try {
      replaceApp(await api.updateApplication(app.id, { status: 'rejected' }))
      setHistory(await api.getAllHistory())
    } catch (e) {
      setError((e as Error).message)
    }
  }

  // Updates right away so the checkbox responds instantly; reverts if saving fails.
  async function toggleDone(ev: AppEvent) {
    const setDone = (done: number) => setEvents((list) => list.map((e) => (e.id === ev.id ? { ...e, done } : e)))
    setDone(ev.done ? 0 : 1)
    try {
      await api.updateEvent(ev.id, { done: !ev.done })
    } catch (e) {
      setDone(ev.done)
      setError((e as Error).message)
    }
  }

  const replaceApp = (updated: Application) => setApps((list) => list.map((a) => (a.id === updated.id ? updated : a)))
  const selected = selectedId != null ? appById.get(selectedId) : undefined
  const openCount = GROUPS.reduce((n, g) => n + groups[g.key].length, 0)

  const note = (ev: AppEvent) => {
    const app = appById.get(ev.application_id)!
    const group = groupOf(ev)
    return (
      <li key={ev.id} className={`note note--${ev.done ? 'done' : group}`}>
        <div className="note__top">
          <span className="note__type">{typeLabel(ev.type)}</span>
          {ev.done ? <span className="muted">done</span> : <DueLabel day={ev.due_at} />}
        </div>
        <p className="note__title">{ev.title}</p>
        <button className="link-button note__app" onClick={() => setSelectedId(app.id)}>
          {app.company} · <span>{app.position}</span>
        </button>
        <div className="note__bottom">
          <StatusChip stage={app.status} />
          <label className="note__done">
            <input type="checkbox" checked={!!ev.done} onChange={() => toggleDone(ev)} />
            Done
          </label>
        </div>
      </li>
    )
  }

  return (
    <>
      <Panel title="Bulletin Board">
        {error && <p className="error">{error}</p>}

        {loading ? (
          <p className="muted">Loading…</p>
        ) : (
          <>
            {openCount === 0 && quiet.length === 0 && (
              <div className="empty">
                <CropIcon stage="oa" size={96} />
                <p className="empty__title">Nothing pinned to the board</p>
                <p>OA deadlines and interviews you add will show up here, soonest first.</p>
              </div>
            )}

            {openCount > 0 &&
              GROUPS.map((g) => {
                const list = groups[g.key]
                if (list.length === 0 && !(g.empty && (g.key === 'today' || g.key === 'week'))) return null
                return (
                  <section key={g.key} className={`board-group board-group--${g.key}`}>
                    <h3>
                      {g.title} <span className="board-group__count">{list.length}</span>
                    </h3>
                    {list.length ? <ul className="notes">{list.map(note)}</ul> : <p className="muted">{g.empty}</p>}
                  </section>
                )
              })}

            {quiet.length > 0 && (
              <section className="board-group board-group--quiet">
                <h3>
                  Gone quiet <span className="board-group__count">{quiet.length}</span>
                </h3>
                <p className="muted board-group__hint">No status change in 2+ weeks and nothing coming up. Follow up, or mark it rejected.</p>
                <ul className="notes">
                  {quiet.map(({ app, days }) => (
                    <li key={app.id} className="note note--quiet">
                      <div className="note__top">
                        <span className="note__type">No reply</span>
                        <span className="due due--quiet">{days} days quiet</span>
                      </div>
                      <button className="link-button note__app" onClick={() => setSelectedId(app.id)}>
                        {app.company} · <span>{app.position}</span>
                      </button>
                      <div className="note__bottom">
                        <StatusChip stage={app.status} />
                        <div className="note__actions">
                          <button className="btn btn--small" onClick={() => setSelectedId(app.id)}>
                            Open
                          </button>
                          <button className="btn btn--small btn--danger" onClick={() => markRejected(app)}>
                            Mark rejected
                          </button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {done.length > 0 && (
              <details className="board-done">
                <summary>Done ({done.length})</summary>
                <ul className="notes">{done.map(note)}</ul>
              </details>
            )}
          </>
        )}
      </Panel>

      {!loading && apps.length > 0 && (
        <Panel title="Pin a reminder">
          <PinForm
            apps={apps}
            onPin={async (data) => {
              const created = await api.createEvent(data)
              setEvents((list) => [...list, created])
            }}
          />
        </Panel>
      )}

      {selected && (
        <Modal title={selected.company} onClose={() => setSelectedId(null)}>
          <ApplicationDetail
            app={selected}
            onStatusChange={async (status: StageKey) => {
              replaceApp(await api.updateApplication(selected.id, { status }))
              setHistory(await api.getAllHistory())
            }}
            onSave={replaceApp}
            onDelete={() => {
              setApps((list) => list.filter((a) => a.id !== selected.id))
              setEvents((list) => list.filter((e) => e.application_id !== selected.id))
              setSelectedId(null)
            }}
            onEventsChange={load}
          />
        </Modal>
      )}
    </>
  )
}

interface PinData {
  application_id: number
  type: EventType
  title: string
  due_at: string | null
}

function PinForm({ apps, onPin }: { apps: Application[]; onPin: (data: PinData) => Promise<void> }) {
  const sorted = useMemo(() => [...apps].sort((a, b) => a.company.localeCompare(b.company)), [apps])
  const [appId, setAppId] = useState('')
  const [type, setType] = useState<EventType>('oa')
  const [title, setTitle] = useState('')
  const [due, setDue] = useState(todayISO())
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      await onPin({ application_id: Number(appId), type, title: title.trim(), due_at: due || null })
      setTitle('')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="pin-form" onSubmit={handleSubmit}>
      <select className="input" required value={appId} onChange={(e) => setAppId(e.target.value)} aria-label="Application">
        <option value="" disabled>
          Choose an application…
        </option>
        {sorted.map((a) => (
          <option key={a.id} value={a.id}>
            {a.company} — {a.position}
          </option>
        ))}
      </select>
      <select className="input" value={type} onChange={(e) => setType(e.target.value as EventType)} aria-label="Type">
        {EVENT_TYPES.map((t) => (
          <option key={t.key} value={t.key}>
            {t.label}
          </option>
        ))}
      </select>
      <input className="input" required placeholder="e.g. HackerRank OA" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Title" />
      <input type="date" className="input" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Due date" />
      <button type="submit" className="btn btn--primary" disabled={saving}>
        {saving ? 'Pinning…' : '📌 Pin it'}
      </button>
      {error && <p className="error">{error}</p>}
    </form>
  )
}
