import { useEffect, useState, type FormEvent } from 'react'
import { api } from '../api'
import { daysBetween, formatTimestamp, todayISO } from '../format'
import { STAGE_BY_KEY, type StageKey } from '../stages'
import { EVENT_TYPES, type AppEvent, type Application, type EventType, type HistoryEntry } from '../types'
import { ApplicationForm } from './ApplicationForm'
import { CompanyLogo } from './CompanyLogo'
import { CropIcon } from './CropIcon'
import { DueLabel } from './DueLabel'
import { StatusSelect } from './StatusSelect'

interface Props {
  app: Application
  onStatusChange: (status: StageKey) => Promise<void>
  onSave: (app: Application) => void
  onDelete: () => void
  onEventsChange: () => void
}

export function ApplicationDetail({ app, onStatusChange, onSave, onDelete, onEventsChange }: Props) {
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [events, setEvents] = useState<AppEvent[]>([])
  const [error, setError] = useState<string | null>(null)

  // Reload the timeline whenever the status changes, from here or from the table.
  useEffect(() => {
    api.getHistory(app.id).then(setHistory, (e: Error) => setError(e.message))
  }, [app.id, app.status])

  useEffect(() => {
    api.listEvents(app.id).then(setEvents, (e: Error) => setError(e.message))
  }, [app.id])

  // Runs an action, showing any error. Resolves to whether it succeeded.
  async function run(action: () => Promise<void>): Promise<boolean> {
    setError(null)
    try {
      await action()
      return true
    } catch (e) {
      setError((e as Error).message)
      return false
    }
  }

  const refreshEvents = async () => {
    setEvents(await api.listEvents(app.id))
    onEventsChange()
  }

  async function handleDelete() {
    if (!confirm(`Delete ${app.company} — ${app.position}? This can't be undone.`)) return
    await run(async () => {
      await api.deleteApplication(app.id)
      onDelete()
    })
  }

  return (
    <div className="detail">
      <div className="detail__top">
        <CropIcon stage={app.status} size={64} title={STAGE_BY_KEY[app.status].crop} />
        <div className="detail__headline">
          <p className="detail__position">
            <CompanyLogo company={app.company} link={app.link} domain={app.company_domain} size={28} />
            {app.position}
          </p>
          <div className="detail__meta">
            <StatusSelect value={app.status} onChange={(s) => run(() => onStatusChange(s))} />
            {app.salary && <span className="detail__salary">{app.salary}</span>}
            {app.link && (
              <a href={app.link} target="_blank" rel="noreferrer">
                Job posting ↗
              </a>
            )}
          </div>
        </div>
      </div>

      {error && <p className="error">{error}</p>}

      <section className="detail__section">
        <h3>Growth timeline</h3>
        <ol className="timeline">
          {history.map((h, i) => (
            <li key={h.id}>
              <CropIcon stage={h.status} size={28} />
              <span className="timeline__label">{STAGE_BY_KEY[h.status].label}</span>
              <span className="muted">
                {formatTimestamp(h.changed_at)}
                {i > 0 && ` · +${daysBetween(history[i - 1].changed_at, h.changed_at)}d`}
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section className="detail__section">
        <h3>Events &amp; deadlines</h3>
        <EventList
          events={events}
          onToggle={(ev) => run(async () => {
            await api.updateEvent(ev.id, { done: !ev.done })
            await refreshEvents()
          })}
          onDelete={(ev) => run(async () => {
            await api.deleteEvent(ev.id)
            await refreshEvents()
          })}
        />
        <AddEventForm
          onAdd={(type, title, due_at) => run(async () => {
            await api.createEvent({ application_id: app.id, type, title, due_at })
            await refreshEvents()
          })}
        />
      </section>

      <section className="detail__section">
        <h3>Details</h3>
        <ApplicationForm
          key={app.id}
          initial={app}
          submitLabel="Save changes"
          onSubmit={async (values) => onSave(await api.updateApplication(app.id, values))}
          extraActions={
            <button type="button" className="btn btn--danger" onClick={handleDelete}>
              Delete
            </button>
          }
        />
      </section>
    </div>
  )
}

interface EventListProps {
  events: AppEvent[]
  onToggle: (ev: AppEvent) => void
  onDelete: (ev: AppEvent) => void
}

function EventList({ events, onToggle, onDelete }: EventListProps) {
  if (events.length === 0) return <p className="muted">No events yet.</p>
  return (
    <ul className="events">
      {events.map((ev) => (
        <li key={ev.id} className={ev.done ? 'events__item--done' : undefined}>
          <input type="checkbox" checked={!!ev.done} onChange={() => onToggle(ev)} aria-label={`Mark "${ev.title}" done`} />
          <span className="events__type">{EVENT_TYPES.find((t) => t.key === ev.type)?.label}</span>
          <span className="events__title">{ev.title}</span>
          {ev.done ? <span className="muted">done</span> : <DueLabel day={ev.due_at} />}
          <button className="btn btn--icon btn--small" onClick={() => onDelete(ev)} aria-label={`Delete "${ev.title}"`}>
            ✕
          </button>
        </li>
      ))}
    </ul>
  )
}

function AddEventForm({ onAdd }: { onAdd: (type: EventType, title: string, due: string | null) => Promise<boolean> }) {
  const [type, setType] = useState<EventType>('oa')
  const [title, setTitle] = useState('')
  const [due, setDue] = useState(todayISO())

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    if (await onAdd(type, title.trim(), due || null)) setTitle('')
  }

  return (
    <form className="add-event" onSubmit={handleSubmit}>
      <select className="input" value={type} onChange={(e) => setType(e.target.value as EventType)} aria-label="Event type">
        {EVENT_TYPES.map((t) => (
          <option key={t.key} value={t.key}>
            {t.label}
          </option>
        ))}
      </select>
      <input className="input" placeholder="e.g. HackerRank OA" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Event title" />
      <input type="date" className="input" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Due date" />
      <button type="submit" className="btn">+ Add</button>
    </form>
  )
}
