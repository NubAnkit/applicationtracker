// Dashboard numbers, computed from applications and their status history.

import { todayISO } from './format'
import type { StageKey } from './stages'
import type { Application, HistoryEntry } from './types'

export type Range = 'all' | '90' | '30'

// The pipeline in order. Rejected is an exit, not a step, so it isn't on the ladder.
export const LADDER: StageKey[] = ['applied', 'oa', 'screen', 'interviewing', 'offer']
const RESPONSES = new Set<StageKey>(['oa', 'screen', 'interviewing', 'offer', 'rejected'])

const DAY_MS = 86_400_000
const parseDay = (day: string) => {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d)
}
const parseTs = (ts: string) => new Date(`${ts.replace(' ', 'T')}Z`)
const dayOf = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

interface Tracked {
  app: Application
  history: HistoryEntry[]
  appliedDay: string
  furthest: number // index into LADDER
}

export interface FunnelStep {
  stage: StageKey
  count: number
  share: number // of all applications sent
}

export interface WeekBucket {
  start: string // Monday, YYYY-MM-DD
  count: number
}

export interface DashboardStats {
  applied: number
  wishlist: number
  active: number
  heardBack: number
  interviews: number
  offers: number
  medianReplyDays: number | null
  replies: number
  funnel: FunnelStep[]
  weeks: WeekBucket[]
}

const monday = (date: Date) => {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}

function median(values: number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

export function computeStats(apps: Application[], history: HistoryEntry[], range: Range): DashboardStats {
  const byApp = new Map<number, HistoryEntry[]>()
  for (const h of history) byApp.set(h.application_id, [...(byApp.get(h.application_id) ?? []), h])

  const cutoff = range === 'all' ? null : dayOf(new Date(parseDay(todayISO()).getTime() - Number(range) * DAY_MS))

  // Applications actually sent (anything past Wishlist), with the day they were sent.
  const tracked: Tracked[] = []
  let wishlist = 0
  for (const app of apps) {
    const hist = byApp.get(app.id) ?? []
    const statuses = new Set<StageKey>([...hist.map((h) => h.status), app.status])
    if (app.status === 'wishlist') {
      wishlist++
      continue
    }
    const firstSent = hist.find((h) => h.status !== 'wishlist')
    const appliedDay = app.applied_date ?? (firstSent ? dayOf(parseTs(firstSent.changed_at)) : app.created_at.slice(0, 10))
    if (cutoff && appliedDay < cutoff) continue
    const furthest = Math.max(0, ...[...statuses].map((s) => LADDER.indexOf(s)))
    tracked.push({ app, history: hist, appliedDay, furthest })
  }

  // Days from sending to the first reply of any kind (including a rejection).
  const replyDays: number[] = []
  let heardBack = 0
  for (const t of tracked) {
    const reply = t.history.find((h) => RESPONSES.has(h.status))
    if (!reply && !RESPONSES.has(t.app.status)) continue
    heardBack++
    if (reply) {
      const sent = t.history.find((h) => h.status === 'applied')
      const sentAt = sent ? parseTs(sent.changed_at) : parseDay(t.appliedDay)
      replyDays.push(Math.max(0, Math.round((parseTs(reply.changed_at).getTime() - sentAt.getTime()) / DAY_MS)))
    }
  }

  const funnel = LADDER.map((stage, i) => {
    const count = tracked.filter((t) => t.furthest >= i).length
    return { stage, count, share: tracked.length ? count / tracked.length : 0 }
  })

  return {
    applied: tracked.length,
    wishlist,
    active: tracked.filter((t) => t.app.status !== 'offer' && t.app.status !== 'rejected').length,
    heardBack,
    interviews: funnel[LADDER.indexOf('screen')].count,
    offers: funnel[LADDER.indexOf('offer')].count,
    medianReplyDays: median(replyDays),
    replies: replyDays.length,
    funnel,
    weeks: weeklyBuckets(tracked, range),
  }
}

// Applications sent per week (Monday start), ending with the current week.
function weeklyBuckets(tracked: Tracked[], range: Range): WeekBucket[] {
  const thisWeek = monday(parseDay(todayISO()))
  let weeks = range === '30' ? 5 : 13
  if (range === 'all' && tracked.length) {
    const earliest = monday(parseDay(tracked.reduce((min, t) => (t.appliedDay < min ? t.appliedDay : min), tracked[0].appliedDay)))
    weeks = Math.min(26, Math.max(8, Math.round((thisWeek.getTime() - earliest.getTime()) / (7 * DAY_MS)) + 1))
  }
  const buckets: WeekBucket[] = []
  for (let i = weeks - 1; i >= 0; i--) {
    const start = new Date(thisWeek)
    start.setDate(start.getDate() - i * 7)
    buckets.push({ start: dayOf(start), count: 0 })
  }
  for (const t of tracked) {
    const start = dayOf(monday(parseDay(t.appliedDay)))
    const bucket = buckets.find((b) => b.start === start)
    if (bucket) bucket.count++
  }
  return buckets
}
