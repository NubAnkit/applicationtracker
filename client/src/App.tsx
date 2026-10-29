import { useState } from 'react'
import { CropIcon } from './components/CropIcon'
import { Panel } from './components/Panel'
import { StatusChip } from './components/StatusChip'
import { STAGES } from './stages'
import { ApplicationsView } from './views/ApplicationsView'

const TABS = [
  { key: 'applications', label: 'Applications' },
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'upcoming', label: 'Upcoming' },
] as const

type TabKey = (typeof TABS)[number]['key']

function App() {
  const [tab, setTab] = useState<TabKey>('applications')

  return (
    <div className="app">
      <header className="sign">
        <CropIcon stage="interviewing" size={40} />
        <h1>Application Tracker</h1>
        <CropIcon stage="offer" size={40} />
      </header>

      <nav className="tabs" aria-label="Views">
        {TABS.map((t) => (
          <button
            key={t.key}
            className={`tab ${tab === t.key ? 'tab--active' : ''}`}
            aria-current={tab === t.key ? 'page' : undefined}
            onClick={() => setTab(t.key)}
          >
            {t.label}
          </button>
        ))}
      </nav>

      <main>
        {tab === 'applications' && (
          <>
            <ApplicationsView />
            <CropGuide />
          </>
        )}

        {tab === 'dashboard' && <ComingSoon title="Harvest Report" />}
        {tab === 'upcoming' && <ComingSoon title="Bulletin Board" />}
      </main>
    </div>
  )
}

function CropGuide() {
  return (
    <details className="crop-guide">
      <summary className="btn">Crop guide</summary>
      <Panel>
        <ul className="legend">
          {STAGES.map((s) => (
            <li key={s.key}>
              <CropIcon stage={s.key} size={48} />
              <StatusChip stage={s.key} />
              <span className="legend__crop">{s.crop}</span>
            </li>
          ))}
        </ul>
      </Panel>
    </details>
  )
}

function ComingSoon({ title }: { title: string }) {
  return (
    <Panel title={title}>
      <div className="empty">
        <CropIcon stage="oa" size={96} />
        <p className="empty__title">Still growing…</p>
        <p>This view is coming soon.</p>
      </div>
    </Panel>
  )
}

export default App
