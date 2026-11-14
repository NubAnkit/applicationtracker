// Small hand-built charts for the dashboard. Marks use --chart-mark; all text uses ink tokens.

import { useEffect, useRef, useState, type FocusEvent, type PointerEvent, type ReactNode } from 'react'
import { formatWeek, pct, plural } from '../format'
import { STAGE_BY_KEY } from '../stages'
import type { FunnelStep, WeekBucket } from '../stats'
import { CropIcon } from './CropIcon'

// ---------- Stat tile ----------

export function StatTile({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="stat">
      <span className="stat__label">{label}</span>
      <span className="stat__value">{value}</span>
      {detail && <span className="stat__detail">{detail}</span>}
    </div>
  )
}

// ---------- Tooltip ----------

interface TipState {
  x: number
  y: number
  value: string
  label: string
}

// One tooltip per chart, positioned over the hovered or focused mark.
function useTooltip() {
  const containerRef = useRef<HTMLDivElement>(null)
  const [tip, setTip] = useState<TipState | null>(null)

  const show = (el: Element, value: string, label: string) => {
    const box = containerRef.current?.getBoundingClientRect()
    const mark = el.getBoundingClientRect()
    if (!box) return
    setTip({ x: mark.left + mark.width / 2 - box.left, y: mark.top - box.top, value, label })
  }
  const handlers = (value: string, label: string) => ({
    onPointerEnter: (e: PointerEvent) => show(e.currentTarget, value, label),
    onFocus: (e: FocusEvent) => show(e.currentTarget, value, label),
    onPointerLeave: () => setTip(null),
    onBlur: () => setTip(null),
  })

  const node = tip && (
    <div className="chart-tip" style={{ left: tip.x, top: tip.y }} role="status">
      <strong>{tip.value}</strong>
      <span>{tip.label}</span>
    </div>
  )
  return { containerRef, handlers, node }
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    if (!ref.current) return
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])
  return { ref, width }
}

// ---------- Table view ----------

export function TableView({ headers, rows }: { headers: string[]; rows: ReactNode[][] }) {
  return (
    <details className="table-view">
      <summary>Show as table</summary>
      <table>
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((cell, j) => (
                <td key={j}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  )
}

// ---------- Funnel: ranked horizontal bars ----------

export function FunnelChart({ steps }: { steps: FunnelStep[] }) {
  const { containerRef, handlers, node } = useTooltip()
  const max = Math.max(1, steps[0]?.count ?? 0)

  return (
    <div className="funnel" ref={containerRef}>
      {steps.map((s) => {
        const label = STAGE_BY_KEY[s.stage].label
        const value = `${plural(s.count, 'application')} · ${pct(s.share)}`
        return (
          <div className="funnel__row" key={s.stage}>
            <span className="funnel__label">
              <CropIcon stage={s.stage} size={20} />
              {label}
            </span>
            <span className="funnel__track">
              <span
                className="funnel__bar"
                style={{ width: s.count ? `max(4px, ${(s.count / max) * 100}%)` : 0 }}
                tabIndex={0}
                aria-label={`${label}: ${value}`}
                {...handlers(value, `reached ${label}`)}
              />
              <span className="funnel__value">
                {s.count} <small>{pct(s.share)}</small>
              </span>
            </span>
          </div>
        )
      })}
      {node}
    </div>
  )
}

// ---------- Weekly columns ----------

const PLOT_HEIGHT = 150
const AXIS_BAND = 28
const LEFT_GUTTER = 28
const TOP_PAD = 18

function niceTicks(max: number): number[] {
  const step = [1, 2, 5, 10, 20, 50].find((s) => max / s <= 4) ?? 100
  const top = Math.max(step, Math.ceil(max / step) * step)
  const ticks = []
  for (let v = 0; v <= top; v += step) ticks.push(v)
  return ticks
}

export function WeeklyChart({ weeks }: { weeks: WeekBucket[] }) {
  const { containerRef, handlers, node } = useTooltip()
  const { ref, width } = useWidth<HTMLDivElement>()

  const ticks = niceTicks(Math.max(...weeks.map((w) => w.count), 1))
  const top = ticks[ticks.length - 1]
  const plotWidth = Math.max(0, width - LEFT_GUTTER)
  const band = weeks.length ? plotWidth / weeks.length : 0
  const colWidth = Math.min(24, band * 0.6)
  const y = (v: number) => TOP_PAD + PLOT_HEIGHT - (v / top) * PLOT_HEIGHT
  const labelEvery = Math.max(1, Math.ceil(weeks.length / Math.max(1, Math.floor(plotWidth / 56))))
  // Label only the busiest week; the axis and tooltip carry the rest.
  const peak = weeks.reduce((best, w, i) => (w.count > weeks[best].count ? i : best), 0)

  return (
    <div className="weekly" ref={containerRef}>
      <div ref={ref}>
        {width > 0 && (
          <svg width={width} height={TOP_PAD + PLOT_HEIGHT + AXIS_BAND} role="img" aria-label="Applications sent per week">
            {ticks.map((t) => (
              <g key={t}>
                <line x1={LEFT_GUTTER} x2={width} y1={y(t)} y2={y(t)} className="chart-grid" />
                <text x={LEFT_GUTTER - 8} y={y(t)} className="chart-tick" textAnchor="end" dominantBaseline="middle">
                  {t}
                </text>
              </g>
            ))}
            {weeks.map((w, i) => {
              const cx = LEFT_GUTTER + band * i + band / 2
              const h = (w.count / top) * PLOT_HEIGHT
              const value = plural(w.count, 'application')
              const label = `week of ${formatWeek(w.start)}`
              return (
                <g key={w.start}>
                  {/* Hit target spans the whole band, not just the painted column. */}
                  <rect
                    x={cx - band / 2}
                    y={TOP_PAD}
                    width={band}
                    height={PLOT_HEIGHT}
                    className="chart-hit"
                    tabIndex={0}
                    aria-label={`${value}, ${label}`}
                    {...handlers(value, label)}
                  />
                  {w.count > 0 && (
                    <path
                      className="chart-mark"
                      d={`M${cx - colWidth / 2},${y(0)} V${y(w.count) + 4} q0,-4 4,-4 H${cx + colWidth / 2 - 4} q4,0 4,4 V${y(0)} Z`}
                      style={{ pointerEvents: 'none' }}
                    />
                  )}
                  {i === peak && w.count > 0 && h > 0 && (
                    <text x={cx} y={y(w.count) - 6} className="chart-value" textAnchor="middle">
                      {w.count}
                    </text>
                  )}
                  {i % labelEvery === (weeks.length - 1) % labelEvery && (
                    <text x={cx} y={TOP_PAD + PLOT_HEIGHT + 18} className="chart-tick" textAnchor="middle">
                      {formatWeek(w.start)}
                    </text>
                  )}
                </g>
              )
            })}
            <line x1={LEFT_GUTTER} x2={width} y1={y(0)} y2={y(0)} className="chart-axis" />
          </svg>
        )}
      </div>
      {node}
    </div>
  )
}
