import type { ReactNode } from 'react'

interface Props {
  title?: string
  actions?: ReactNode
  children: ReactNode
  className?: string
}

// Parchment content area inside a wooden pixel frame, with an optional plaque title.
export function Panel({ title, actions, children, className = '' }: Props) {
  return (
    <section className={`panel ${title ? 'panel--titled' : ''} ${className}`}>
      {(title || actions) && (
        <header className="panel__header">
          {title && <h2 className="plaque">{title}</h2>}
          {actions && <div className="panel__actions">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  )
}
