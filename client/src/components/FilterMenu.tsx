import { useEffect, useRef, useState, type ReactNode } from 'react'

export interface FilterOption<K extends string> {
  key: K
  label: string
  icon?: ReactNode
}

interface Props<K extends string> {
  label: string
  options: FilterOption<K>[]
  selected: K[]
  onChange: (selected: K[]) => void
  shortcuts?: { label: string; keys: K[] }[]
  showLabel?: boolean
  align?: 'left' | 'right'
}

// Funnel button with a checkbox popover. Highlighted with a count while active.
export function FilterMenu<K extends string>({ label, options, selected, onChange, shortcuts, showLabel, align = 'left' }: Props<K>) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const active = selected.length > 0

  // Close on outside click or Esc.
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const toggle = (key: K) => onChange(selected.includes(key) ? selected.filter((k) => k !== key) : [...selected, key])

  return (
    <div className="filter" ref={ref}>
      <button
        type="button"
        className={`filter__button ${active ? 'filter__button--active' : ''} ${showLabel ? 'filter__button--labeled' : ''}`}
        aria-label={`Filter by ${label}${active ? ` (${selected.length} selected)` : ''}`}
        aria-expanded={open}
        title={`Filter by ${label}`}
        onClick={(e) => {
          e.stopPropagation()
          setOpen((o) => !o)
        }}
      >
        <FunnelIcon />
        {showLabel && <span>{label}</span>}
        {active && <span className="filter__count">{selected.length}</span>}
      </button>

      {open && (
        <div className={`filter__pop filter__pop--${align}`} role="group" aria-label={`Filter by ${label}`}>
          {shortcuts && (
            <div className="filter__shortcuts">
              {shortcuts.map((s) => (
                <button key={s.label} type="button" className="btn btn--small" onClick={() => onChange(s.keys)}>
                  {s.label}
                </button>
              ))}
            </div>
          )}
          {options.map((o) => (
            <label key={o.key} className="filter__option">
              <input type="checkbox" checked={selected.includes(o.key)} onChange={() => toggle(o.key)} />
              {o.icon}
              {o.label}
            </label>
          ))}
          <button type="button" className="filter__clear" disabled={!active} onClick={() => onChange([])}>
            Clear
          </button>
        </div>
      )}
    </div>
  )
}

// 7x7 pixel funnel that follows the text color.
function FunnelIcon() {
  const rows = ['#######', '.#####.', '..###..', '..###..', '...#...', '...#...', '...#...']
  return (
    <svg width="14" height="14" viewBox="0 0 7 7" shapeRendering="crispEdges" aria-hidden="true">
      {rows.flatMap((row, y) => [...row].map((c, x) => (c === '#' ? <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="currentColor" /> : null)))}
    </svg>
  )
}
