import { daysUntil, formatDay, relativeDay } from '../format'

// A date with a relative hint, highlighted when it's soon or past.
export function DueLabel({ day }: { day: string | null }) {
  if (!day) return <span className="muted">—</span>
  const n = daysUntil(day)
  const tone = n < 0 ? 'overdue' : n <= 3 ? 'soon' : 'later'
  return (
    <span className={`due due--${tone}`}>
      {formatDay(day)} <small>({relativeDay(day)})</small>
    </span>
  )
}
