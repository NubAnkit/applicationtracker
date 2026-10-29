import { useEffect, useMemo, useState } from 'react'
import { api } from '../api'
import { ApplicationDetail } from '../components/ApplicationDetail'
import { ApplicationForm } from '../components/ApplicationForm'
import { CropIcon } from '../components/CropIcon'
import { DueLabel } from '../components/DueLabel'
import { Modal } from '../components/Modal'
import { Panel } from '../components/Panel'
import { StatusSelect } from '../components/StatusSelect'
import { formatDay, todayISO } from '../format'
import { STAGES, STAGE_BY_KEY, type StageKey } from '../stages'
import { WORK_MODES, type Application } from '../types'

type SortKey = 'company' | 'position' | 'status' | 'applied_date' | 'next_due_at'
type Filter = 'all' | 'open' | 'closed' | StageKey

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: 'applied_date', label: 'Applied' },
  { key: 'next_due_at', label: 'Next deadline' },
  { key: 'company', label: 'Company' },
  { key: 'position', label: 'Position' },
  { key: 'status', label: 'Status' },
]

const STAGE_ORDER = Object.fromEntries(STAGES.map((s, i) => [s.key, i])) as Record<StageKey, number>

// Compares by the sort key; empty values always sort last.
function compare(a: Application, b: Application, key: SortKey, dir: 1 | -1): number {
  if (key === 'status') return (STAGE_ORDER[a.status] - STAGE_ORDER[b.status]) * dir
  const av = a[key]
  const bv = b[key]
  if (!av && !bv) return 0
  if (!av) return 1
  if (!bv) return -1
  return av.localeCompare(bv, undefined, { sensitivity: 'base' }) * dir
}

export function ApplicationsView() {
  const [apps, setApps] = useState<Application[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'applied_date', dir: -1 })
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [adding, setAdding] = useState(false)

  const load = () =>
    api.listApplications().then(
      (rows) => {
        setApps(rows)
        setError(null)
      },
      (e: Error) => setError(e.message),
    )

  useEffect(() => {
    load().finally(() => setLoading(false))
  }, [])

  const replaceApp = (updated: Application) => setApps((list) => list.map((a) => (a.id === updated.id ? updated : a)))

  async function changeStatus(id: number, status: StageKey) {
    replaceApp(await api.updateApplication(id, { status }))
  }

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    return apps
      .filter((a) => {
        if (filter === 'open' && STAGE_BY_KEY[a.status].closed) return false
        if (filter === 'closed' && !STAGE_BY_KEY[a.status].closed) return false
        if (filter !== 'all' && filter !== 'open' && filter !== 'closed' && a.status !== filter) return false
        return !q || [a.company, a.position, a.location].some((f) => f?.toLowerCase().includes(q))
      })
      .sort((a, b) => compare(a, b, sort.key, sort.dir))
  }, [apps, search, filter, sort])

  const growing = apps.filter((a) => !STAGE_BY_KEY[a.status].closed).length
  const harvested = apps.filter((a) => a.status === 'offer').length
  const selected = apps.find((a) => a.id === selectedId)

  const toggleSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: key === 'applied_date' ? -1 : 1 }))

  const header = (key: SortKey, label: string) => (
    <th aria-sort={sort.key === key ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}>
      <button className="th-sort" onClick={() => toggleSort(key)}>
        {label}
        <span aria-hidden="true">{sort.key === key ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}</span>
      </button>
    </th>
  )

  return (
    <>
      <Panel
        title="Your Fields"
        actions={
          <button className="btn btn--primary" onClick={() => setAdding(true)}>
            + Plant application
          </button>
        }
      >
        {apps.length > 0 && (
          <p className="field-summary">
            <strong>{apps.length}</strong> planted · <strong>{growing}</strong> growing · <strong>{harvested}</strong> harvested
          </p>
        )}

        <div className="toolbar">
          <input
            type="search"
            className="input toolbar__search"
            placeholder="Search company, position, location…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search"
          />
          <select className="input" value={filter} onChange={(e) => setFilter(e.target.value as Filter)} aria-label="Filter by status">
            <option value="all">All statuses</option>
            <option value="open">Still growing</option>
            <option value="closed">Closed</option>
            <optgroup label="Stage">
              {STAGES.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </optgroup>
          </select>
          <div className="toolbar__sort">
            <select
              className="input"
              value={sort.key}
              onChange={(e) => setSort((s) => ({ ...s, key: e.target.value as SortKey }))}
              aria-label="Sort by"
            >
              {SORT_OPTIONS.map((o) => (
                <option key={o.key} value={o.key}>
                  Sort: {o.label}
                </option>
              ))}
            </select>
            <button
              className="btn btn--icon"
              onClick={() => setSort((s) => ({ ...s, dir: s.dir === 1 ? -1 : 1 }))}
              aria-label={sort.dir === 1 ? 'Sorted ascending' : 'Sorted descending'}
            >
              {sort.dir === 1 ? '▲' : '▼'}
            </button>
          </div>
        </div>

        {error && <p className="error">{error}</p>}

        {loading ? (
          <p className="muted">Loading…</p>
        ) : apps.length === 0 ? (
          <div className="empty">
            <CropIcon stage="withdrawn" size={96} />
            <p className="empty__title">No crops planted yet</p>
            <p>Add your first application to start growing your field.</p>
          </div>
        ) : visible.length === 0 ? (
          <p className="muted empty">Nothing matches those filters.</p>
        ) : (
          <table className="crops">
            <thead>
              <tr>
                {header('company', 'Company')}
                {header('position', 'Position')}
                <th>Location</th>
                {header('status', 'Status')}
                {header('applied_date', 'Applied')}
                {header('next_due_at', 'Next deadline')}
                <th>
                  <span className="sr-only">Link</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((a) => (
                <tr key={a.id} onClick={() => setSelectedId(a.id)}>
                  <td className="crops__company">
                    <button className="link-button" onClick={() => setSelectedId(a.id)}>
                      {a.company}
                    </button>
                  </td>
                  <td className="crops__position">{a.position}</td>
                  <td className="crops__location" data-label="Location">
                    {a.location ?? <span className="muted">—</span>}
                    {a.work_mode && <span className="tag">{WORK_MODES.find((m) => m.key === a.work_mode)?.label}</span>}
                  </td>
                  <td className="crops__status">
                    <StatusSelect value={a.status} onChange={(s) => changeStatus(a.id, s).catch((e: Error) => setError(e.message))} />
                  </td>
                  <td data-label="Applied">{formatDay(a.applied_date)}</td>
                  <td data-label="Next deadline">
                    <DueLabel day={a.next_due_at} />
                  </td>
                  <td className="crops__link">
                    {a.link && (
                      <a href={a.link} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} aria-label={`Open ${a.company} job posting`}>
                        Posting ↗
                      </a>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>

      {adding && (
        <Modal title="Plant an application" onClose={() => setAdding(false)}>
          <ApplicationForm
            initial={{ status: 'applied', applied_date: todayISO() }}
            showStatus
            submitLabel="Plant it 🌱"
            onSubmit={async (values) => {
              const created = await api.createApplication(values)
              setApps((list) => [created, ...list])
              setAdding(false)
            }}
          />
        </Modal>
      )}

      {selected && (
        <Modal title={selected.company} onClose={() => setSelectedId(null)}>
          <ApplicationDetail
            app={selected}
            onStatusChange={(s) => changeStatus(selected.id, s)}
            onSave={replaceApp}
            onDelete={() => {
              setApps((list) => list.filter((a) => a.id !== selected.id))
              setSelectedId(null)
            }}
            onEventsChange={load}
          />
        </Modal>
      )}
    </>
  )
}
