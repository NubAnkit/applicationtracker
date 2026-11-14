import { useEffect, useMemo, useState } from 'react'
import { api } from '../api'
import { FunnelChart, StatTile, TableView, WeeklyChart } from '../components/charts'
import { CropIcon } from '../components/CropIcon'
import { Panel } from '../components/Panel'
import { formatWeek, pct, plural } from '../format'
import { STAGE_BY_KEY } from '../stages'
import { computeStats, type Range } from '../stats'
import type { Application, HistoryEntry } from '../types'

const RANGES: { key: Range; label: string }[] = [
  { key: 'all', label: 'All time' },
  { key: '90', label: 'Last 90 days' },
  { key: '30', label: 'Last 30 days' },
]

export function DashboardView() {
  const [apps, setApps] = useState<Application[] | null>(null)
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [error, setError] = useState<string | null>(null)
  const [range, setRange] = useState<Range>('all')

  useEffect(() => {
    Promise.all([api.listApplications(), api.getAllHistory()]).then(
      ([a, h]) => {
        setApps(a)
        setHistory(h)
      },
      (e: Error) => setError(e.message),
    )
  }, [])

  const stats = useMemo(() => (apps ? computeStats(apps, history, range) : null), [apps, history, range])

  if (error) return <Panel title="Harvest Report"><p className="error">{error}</p></Panel>
  if (!stats) return <Panel title="Harvest Report"><p className="muted">Loading…</p></Panel>

  const rate = (n: number) => (stats.applied ? pct(n / stats.applied) : '—')

  return (
    <>
      <Panel title="Harvest Report">
        <div className="range-filter" role="radiogroup" aria-label="Date range">
          {RANGES.map((r) => (
            <button
              key={r.key}
              role="radio"
              aria-checked={range === r.key}
              className={`range-filter__option ${range === r.key ? 'range-filter__option--active' : ''}`}
              onClick={() => setRange(r.key)}
            >
              {r.label}
            </button>
          ))}
        </div>

        {stats.applied === 0 ? (
          <div className="empty">
            <CropIcon stage="applied" size={96} />
            <p className="empty__title">Nothing planted {range === 'all' ? 'yet' : 'in this range'}</p>
            <p>Send a few applications and your harvest report will grow here.</p>
          </div>
        ) : (
          <div className="stats">
            <StatTile label="Applications sent" value={String(stats.applied)} detail={stats.wishlist ? `${stats.wishlist} on wishlist` : undefined} />
            <StatTile label="Heard back" value={rate(stats.heardBack)} detail={`${stats.heardBack} of ${stats.applied}, incl. rejections`} />
            <StatTile label="Reached interviews" value={rate(stats.interviews)} detail={`${stats.interviews} of ${stats.applied}`} />
            <StatTile label="Offers" value={String(stats.offers)} detail={stats.offers ? rate(stats.offers) + ' of applications' : undefined} />
            <StatTile
              label="Typical reply time"
              value={stats.medianReplyDays === null ? '—' : plural(Math.round(stats.medianReplyDays), 'day')}
              detail={stats.replies ? `median of ${plural(stats.replies, 'reply', 'replies')}` : 'no replies yet'}
            />
            <StatTile label="Still growing" value={String(stats.active)} detail="waiting or in progress" />
          </div>
        )}
      </Panel>

      {stats.applied > 0 && (
        <div className="dashboard-charts">
          <Panel title="How far they got">
            <p className="chart-subtitle">Applications that reached each stage, as a share of all sent.</p>
            <FunnelChart steps={stats.funnel} />
            <TableView
              headers={['Stage', 'Applications', 'Share']}
              rows={stats.funnel.map((s) => [STAGE_BY_KEY[s.stage].label, s.count, pct(s.share)])}
            />
          </Panel>

          <Panel title="Applications per week">
            <p className="chart-subtitle">By the date you applied. Weeks start on Monday.</p>
            <WeeklyChart weeks={stats.weeks} />
            <TableView headers={['Week of', 'Applications']} rows={stats.weeks.map((w) => [formatWeek(w.start), w.count])} />
          </Panel>
        </div>
      )}
    </>
  )
}
