import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { api } from '../api'
import { AddApplication } from '../components/AddApplication'
import { ApplicationDetail } from '../components/ApplicationDetail'
import { CompanyLogo } from '../components/CompanyLogo'
import { CropIcon } from '../components/CropIcon'
import { DueLabel } from '../components/DueLabel'
import { FilterMenu, type FilterOption } from '../components/FilterMenu'
import { Modal } from '../components/Modal'
import { Panel } from '../components/Panel'
import { SeedBag } from '../components/SeedBag'
import { PixelGlyph } from '../components/PixelGlyph'
import { StatusSelect } from '../components/StatusSelect'
import { formatDay } from '../format'
import { STAGES, STAGE_BY_KEY, type StageKey } from '../stages'
import { WORK_MODES, type Application, type SavedLink, type WorkMode } from '../types'

// "https://www.linkedin.com/jobs/view/123" → "linkedin.com"
const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

type SortKey = 'company' | 'position' | 'status' | 'applied_date' | 'next_due_at'

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: 'applied_date', label: 'Applied' },
  { key: 'next_due_at', label: 'Next deadline' },
  { key: 'company', label: 'Company' },
  { key: 'position', label: 'Position' },
  { key: 'status', label: 'Status' },
]

const STATUS_OPTIONS: FilterOption<StageKey>[] = STAGES.map((s) => ({ key: s.key, label: s.label, icon: <CropIcon stage={s.key} size={18} /> }))
const STATUS_SHORTCUTS = [
  { label: 'Still growing', keys: STAGES.filter((s) => !s.closed).map((s) => s.key) },
  { label: 'Closed', keys: STAGES.filter((s) => s.closed).map((s) => s.key) },
]
const MODE_OPTIONS: FilterOption<WorkMode>[] = WORK_MODES

// Remote/Hybrid/On-site tag, skipped when the location already says it (e.g. "Remote").
function workModeTag(a: Application) {
  const label = WORK_MODES.find((m) => m.key === a.work_mode)?.label
  if (!label || a.location?.toLowerCase().includes(label.toLowerCase())) return null
  return <span className="tag">{label}</span>
}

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
  const [statuses, setStatuses] = useState<StageKey[]>([])
  const [modes, setModes] = useState<WorkMode[]>([])
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'applied_date', dir: -1 })
  const [selectedId, setSelectedId] = useState<number | null>(null)
  // null: closed; start: opened from a saved link ("Applied ✓" on the To Apply tab)
  const [adding, setAdding] = useState<{ start?: SavedLink } | null>(null)
  const [view, setView] = useState<'fields' | 'todo'>('fields')
  const [toApplyCount, setToApplyCount] = useState(0)
  const [seedBagKey, setSeedBagKey] = useState(0)
  // To Apply entries that look like the job just planted (same company and title, different link).
  const [lookalikes, setLookalikes] = useState<SavedLink[] | null>(null)
  const [removing, setRemoving] = useState(false)

  async function removeLookalikes() {
    if (!lookalikes) return
    setRemoving(true)
    await Promise.allSettled(lookalikes.map((l) => api.deleteSavedLink(l.id)))
    setRemoving(false)
    setLookalikes(null)
    setSeedBagKey((k) => k + 1)
  }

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

  useEffect(() => {
    api.listSavedLinks().then((links) => setToApplyCount(links.length), () => setToApplyCount(0))
  }, [seedBagKey])

  const replaceApp = (updated: Application) => setApps((list) => list.map((a) => (a.id === updated.id ? updated : a)))

  async function changeStatus(id: number, status: StageKey) {
    replaceApp(await api.updateApplication(id, { status }))
  }

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    return apps
      .filter((a) => {
        if (statuses.length && !statuses.includes(a.status)) return false
        if (modes.length && !(a.work_mode && modes.includes(a.work_mode))) return false
        return !q || [a.company, a.position, a.location].some((f) => f?.toLowerCase().includes(q))
      })
      .sort((a, b) => compare(a, b, sort.key, sort.dir))
  }, [apps, search, statuses, modes, sort])

  // Show "Still growing" / "Closed" as one chip when the selection matches a shortcut exactly.
  const statusShortcut = STATUS_SHORTCUTS.find((sc) => sc.keys.length === statuses.length && sc.keys.every((k) => statuses.includes(k)))
  const filtered = statuses.length > 0 || modes.length > 0 || search.trim() !== ''
  const clearFilters = () => {
    setStatuses([])
    setModes([])
    setSearch('')
  }

  const statusFilter = (props: { showLabel?: boolean; align?: 'left' | 'right' }) => (
    <FilterMenu label="Status" options={STATUS_OPTIONS} selected={statuses} onChange={setStatuses} shortcuts={STATUS_SHORTCUTS} {...props} />
  )
  const modeFilter = (props: { showLabel?: boolean; align?: 'left' | 'right' }) => (
    <FilterMenu label="Work mode" options={MODE_OPTIONS} selected={modes} onChange={setModes} {...props} />
  )

  const growing = apps.filter((a) => !STAGE_BY_KEY[a.status].closed).length
  const harvested = apps.filter((a) => a.status === 'offer').length
  const selected = apps.find((a) => a.id === selectedId)

  const toggleSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: key === 'applied_date' ? -1 : 1 }))

  const header = (key: SortKey, label: string, filter?: ReactNode) => (
    <th aria-sort={sort.key === key ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}>
      <span className="th-inner">
        <button className="th-sort" onClick={() => toggleSort(key)}>
          {label}
          {sort.key === key && <PixelGlyph glyph={sort.dir === 1 ? 'arrowUp' : 'arrowDown'} />}
        </button>
        {filter}
      </span>
    </th>
  )

  return (
    <>
      <Panel
        tabs={[
          { key: 'fields', label: 'Your Fields' },
          { key: 'todo', label: `To Apply${toApplyCount ? ` (${toApplyCount})` : ''}` },
        ]}
        activeTab={view}
        onTabChange={(key) => setView(key as typeof view)}
        actions={
          view === 'fields' && (
            <button className="btn btn--primary" onClick={() => setAdding({})}>
              + Plant application
            </button>
          )
        }
      >
        {view === 'todo' ? (
          <SeedBag refreshKey={seedBagKey} onCount={setToApplyCount} onApply={(link) => setAdding({ start: link })} />
        ) : (
          <>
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
              <div className="toolbar__mobile">
                {statusFilter({ showLabel: true })}
                {modeFilter({ showLabel: true })}
              </div>
              <div className="toolbar__mobile">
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
                  <PixelGlyph glyph={sort.dir === 1 ? 'arrowUp' : 'arrowDown'} scale={3} />
                </button>
              </div>
            </div>

            {filtered && (
              <div className="active-filters">
                <span className="muted">
                  Showing {visible.length} of {apps.length}:
                </span>
                {search.trim() && (
                  <button className="active-filters__chip" onClick={() => setSearch('')} aria-label={`Remove search "${search.trim()}"`}>
                    “{search.trim()}” ✕
                  </button>
                )}
                {statusShortcut ? (
                  <button className="active-filters__chip" onClick={() => setStatuses([])} aria-label={`Remove ${statusShortcut.label} filter`}>
                    {statusShortcut.label} ✕
                  </button>
                ) : (
                  statuses.map((k) => (
                    <button key={k} className="active-filters__chip" onClick={() => setStatuses(statuses.filter((s) => s !== k))} aria-label={`Remove ${STAGE_BY_KEY[k].label} filter`}>
                      <CropIcon stage={k} size={16} /> {STAGE_BY_KEY[k].label} ✕
                    </button>
                  ))
                )}
                {modes.map((k) => (
                  <button key={k} className="active-filters__chip" onClick={() => setModes(modes.filter((m) => m !== k))} aria-label={`Remove ${k} filter`}>
                    {WORK_MODES.find((m) => m.key === k)?.label} ✕
                  </button>
                ))}
                <button className="link-button active-filters__clear" onClick={clearFilters}>
                  Clear all
                </button>
              </div>
            )}

            {error && <p className="error">{error}</p>}

            {loading ? (
              <p className="muted">Loading…</p>
            ) : apps.length === 0 ? (
              <div className="empty">
                <CropIcon stage="wishlist" size={96} />
                <p className="empty__title">No crops planted yet</p>
                <p>Add your first application to start growing your field.</p>
              </div>
            ) : visible.length === 0 ? (
              <div className="empty">
                <p>Nothing matches those filters.</p>
                <button className="btn" onClick={clearFilters}>
                  Clear filters
                </button>
              </div>
            ) : (
              <table className="crops">
                <thead>
                  <tr>
                    {header('company', 'Company')}
                    {header('position', 'Position')}
                    <th>
                      <span className="th-inner">
                        Location
                        {modeFilter({})}
                      </span>
                    </th>
                    {header('status', 'Status', statusFilter({}))}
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
                        <span className="company-cell">
                          <CompanyLogo company={a.company} link={a.link} domain={a.company_domain} />
                          <button className="link-button" onClick={() => setSelectedId(a.id)}>
                            {a.company}
                          </button>
                        </span>
                      </td>
                      <td className="crops__position">{a.position}</td>
                      <td className="crops__location" data-label="Location">
                        {a.location ?? <span className="muted">—</span>}
                        {workModeTag(a)}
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
          </>
        )}
      </Panel>

      {adding && (
        <Modal title="Plant an application" onClose={() => setAdding(null)}>
          <AddApplication
            start={adding.start}
            onCreated={(created) => {
              setApps((list) => [created, ...list])
              setAdding(null)
              setSeedBagKey((k) => k + 1) // the server removes a matching saved link
              if (created.similar_saved?.length) setLookalikes(created.similar_saved)
            }}
          />
        </Modal>
      )}

      {lookalikes && (
        <Modal title="Already on your To Apply list?" onClose={() => setLookalikes(null)}>
          <p>
            {lookalikes.length === 1 ? 'This looks like the job you just planted' : 'These look like the job you just planted'}, saved under a different link:
          </p>
          <ul className="lookalikes">
            {lookalikes.map((l) => (
              <li key={l.id}>
                <a href={l.url} target="_blank" rel="noreferrer">
                  <strong>{l.company}</strong> · {l.position} ↗
                </a>
                <span className="muted"> · {hostOf(l.url)}</span>
              </li>
            ))}
          </ul>
          <div className="lookalikes__actions">
            <button className="btn" onClick={() => setLookalikes(null)} disabled={removing}>
              Keep {lookalikes.length === 1 ? 'it' : 'them'}
            </button>
            <button className="btn btn--primary" data-autofocus onClick={removeLookalikes} disabled={removing}>
              {removing ? 'Removing…' : 'Remove from To Apply'}
            </button>
          </div>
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
