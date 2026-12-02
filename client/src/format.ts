// Date helpers. Day fields (applied_date, due_at) are plain YYYY-MM-DD in local time;
// timestamps (created_at, changed_at) are UTC "YYYY-MM-DD HH:MM:SS" from SQLite.

const DAY_MS = 86_400_000

export function todayISO(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function parseDay(day: string): Date {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d)
}

function parseTimestamp(ts: string): Date {
  return new Date(`${ts.replace(' ', 'T')}Z`)
}

function formatDate(date: Date): string {
  const sameYear = date.getFullYear() === new Date().getFullYear()
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: sameYear ? undefined : 'numeric' })
}

export const formatDay = (day: string | null) => (day ? formatDate(parseDay(day)) : '—')
export const formatTimestamp = (ts: string) => formatDate(parseTimestamp(ts))

// Whole days from today until `day` (negative if past).
// A YYYY-MM-DD day shifted by n days.
export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number)
  const date = new Date(y, m - 1, d + n)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function daysUntil(day: string): number {
  return Math.round((parseDay(day).getTime() - parseDay(todayISO()).getTime()) / DAY_MS)
}

export function relativeDay(day: string): string {
  const n = daysUntil(day)
  if (n === 0) return 'today'
  if (n === 1) return 'tomorrow'
  if (n === -1) return 'yesterday'
  return n > 0 ? `in ${n} days` : `${-n} days ago`
}

export const pct = (share: number) => `${Math.round(share * 100)}%`
export const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`
export const formatWeek = (start: string) => formatDate(parseDay(start)).replace(/,? \d{4}$/, '')

// Whole days between two timestamps.
export function daysBetween(fromTs: string, toTs: string): number {
  return Math.round((parseTimestamp(toTs).getTime() - parseTimestamp(fromTs).getTime()) / DAY_MS)
}
