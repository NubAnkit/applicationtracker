import type { ReactNode } from 'react'

interface PanelTab {
  key: string
  label: string
}

interface Props {
  title?: string
  actions?: ReactNode
  children: ReactNode
  className?: string
  // Several plaques that switch the panel's content, in place of a single title.
  tabs?: PanelTab[]
  activeTab?: string
  onTabChange?: (key: string) => void
}

// Parchment content area inside a wooden pixel frame, with an optional plaque title (or plaque tabs).
export function Panel({ title, actions, children, className = '', tabs, activeTab, onTabChange }: Props) {
  const hasHeader = title || tabs || actions
  return (
    <section className={`panel ${hasHeader ? 'panel--titled' : ''} ${className}`}>
      {hasHeader && (
        <header className="panel__header">
          {tabs ? (
            <div className="plaque-tabs" role="tablist">
              {tabs.map((t) => (
                <button
                  key={t.key}
                  role="tab"
                  aria-selected={t.key === activeTab}
                  className={`plaque plaque--tab ${t.key === activeTab ? 'plaque--active' : ''}`}
                  onClick={() => onTabChange?.(t.key)}
                >
                  {t.label}
                </button>
              ))}
            </div>
          ) : (
            title && <h2 className="plaque">{title}</h2>
          )}
          {actions && <div className="panel__actions">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  )
}
