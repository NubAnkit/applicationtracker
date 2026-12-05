import { useEffect, useState } from 'react'
import { AUTH_REQUIRED_EVENT, api } from './api'
import { CropIcon } from './components/CropIcon'
import { Login } from './components/Login'
import { Modal } from './components/Modal'
import { Panel } from './components/Panel'
import { SettingsForm } from './components/SettingsForm'
import { StatusChip } from './components/StatusChip'
import { daysUntil } from './format'
import { SettingsContext } from './settingsContext'
import { STAGES } from './stages'
import type { Settings } from './types'
import { ApplicationsView } from './views/ApplicationsView'
import { ContactsView } from './views/ContactsView'
import { DashboardView } from './views/DashboardView'
import { PracticeView } from './views/PracticeView'
import { UpcomingView } from './views/UpcomingView'

const TABS = [
  { key: 'applications', label: 'Applications' },
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'people', label: 'People' },
  { key: 'practice', label: 'Practice' },
] as const

type TabKey = (typeof TABS)[number]['key']

type AuthState = 'checking' | 'in' | 'out'

function App() {
  const [tab, setTab] = useState<TabKey>('applications')
  const [auth, setAuth] = useState<AuthState>('checking')
  const [authEnabled, setAuthEnabled] = useState(false)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [showSettings, setShowSettings] = useState(false)

  useEffect(() => {
    api.session().then(
      (s) => {
        setAuthEnabled(Boolean(s.authEnabled))
        setAuth(s.authenticated ? 'in' : 'out')
      },
      () => setAuth('out'),
    )
    // Any 401 from the API (e.g. an expired session) sends us back to the login screen.
    const onAuthRequired = () => setAuth('out')
    window.addEventListener(AUTH_REQUIRED_EVENT, onAuthRequired)
    return () => window.removeEventListener(AUTH_REQUIRED_EVENT, onAuthRequired)
  }, [])

  useEffect(() => {
    if (auth === 'in') api.getSettings().then(setSettings, () => setSettings(null))
  }, [auth])

  // Open events due within 3 days (overdue included), shown as a count on the Upcoming tab.
  const [dueSoon, setDueSoon] = useState(0)
  useEffect(() => {
    if (auth !== 'in') return
    api.listAllEvents().then(
      (events) => setDueSoon(events.filter((e) => !e.done && e.due_at && daysUntil(e.due_at) <= 3).length),
      () => setDueSoon(0),
    )
  }, [auth, tab])

  // Estimated Claude spend, shown as a small footnote. Refreshed whenever the tab changes.
  const [usage, setUsage] = useState<{ month: number; total: number; calls: number } | null>(null)
  useEffect(() => {
    if (auth !== 'in') return
    api.usage().then(
      (u) => setUsage({ month: u.month_usd, total: u.total_usd, calls: u.total_calls }),
      () => setUsage(null),
    )
  }, [auth, tab])

  async function logout() {
    await api.logout().catch(() => null)
    setAuth('out')
  }

  const header = (
    <header className="sign">
      <CropIcon stage="interviewing" size={40} />
      <h1>Application Tracker</h1>
      <CropIcon stage="offer" size={40} />
    </header>
  )

  if (auth !== 'in') {
    return (
      <div className="app">
        {header}
        {auth === 'out' && <Login onLoggedIn={() => setAuth('in')} />}
      </div>
    )
  }

  return (
    <SettingsContext.Provider value={settings}>
      <div className="app">
        {header}

        <div className="account-bar">
          <button className="btn btn--small" onClick={() => setShowSettings(true)} disabled={!settings}>
            Settings
          </button>
          {authEnabled && (
            <button className="btn btn--small" onClick={logout}>
              Log out
            </button>
          )}
        </div>

        <nav className="tabs" aria-label="Views">
          {TABS.map((t) => (
            <button
              key={t.key}
              className={`tab ${tab === t.key ? 'tab--active' : ''}`}
              aria-current={tab === t.key ? 'page' : undefined}
              onClick={() => setTab(t.key)}
            >
              {t.label}
              {t.key === 'upcoming' && dueSoon > 0 && (
                <span className="tab__badge" aria-label={`${dueSoon} due within 3 days`}>
                  {dueSoon}
                </span>
              )}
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

          {tab === 'dashboard' && <DashboardView />}
          {tab === 'upcoming' && <UpcomingView />}
          {tab === 'people' && <ContactsView />}
          {tab === 'practice' && <PracticeView />}
        </main>

        {usage && (
          <footer
            className="usage-footer"
            title="Estimated from the tokens this app has used since usage tracking began. Your Anthropic Console shows the actual bill."
          >
            Claude usage: <strong>{formatUsd(usage.month)}</strong> this month · <strong>{formatUsd(usage.total)}</strong> total (
            {usage.calls} {usage.calls === 1 ? 'call' : 'calls'})
          </footer>
        )}

        {showSettings && settings && (
          <Modal title="Settings" onClose={() => setShowSettings(false)}>
            <SettingsForm
              settings={settings}
              onSaved={(s) => {
                setSettings(s)
                setShowSettings(false)
              }}
            />
          </Modal>
        )}
      </div>
    </SettingsContext.Provider>
  )
}

// Cents for normal amounts, more digits while spend is still tiny.
const formatUsd = (v: number) => `$${v >= 1 ? v.toFixed(2) : v.toFixed(4)}`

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


export default App
