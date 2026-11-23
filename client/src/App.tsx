import { useEffect, useState } from 'react'
import { AUTH_REQUIRED_EVENT, PROFILE_REQUIRED_EVENT, api } from './api'
import { CropIcon } from './components/CropIcon'
import { Login } from './components/Login'
import { Modal } from './components/Modal'
import { Panel } from './components/Panel'
import { ProfilePicker } from './components/ProfilePicker'
import { SettingsForm } from './components/SettingsForm'
import { StatusChip } from './components/StatusChip'
import { daysUntil } from './format'
import { ProfileContext } from './profileContext'
import { STAGES } from './stages'
import type { Profile } from './types'
import { ApplicationsView } from './views/ApplicationsView'
import { DashboardView } from './views/DashboardView'
import { PracticeView } from './views/PracticeView'
import { UpcomingView } from './views/UpcomingView'

const TABS = [
  { key: 'applications', label: 'Applications' },
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'practice', label: 'Practice' },
] as const

type TabKey = (typeof TABS)[number]['key']

// out: gate password needed · pick: past the gate, no profile chosen · in: profile chosen
type AuthState = 'checking' | 'out' | 'pick' | 'in'

function App() {
  const [tab, setTab] = useState<TabKey>('applications')
  const [auth, setAuth] = useState<AuthState>('checking')
  const [authEnabled, setAuthEnabled] = useState(false)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [showSettings, setShowSettings] = useState(false)

  const checkSession = () =>
    api.session().then(
      (s) => {
        setAuthEnabled(Boolean(s.authEnabled))
        setProfile(s.profile ?? null)
        setAuth(!s.authenticated ? 'out' : s.profile ? 'in' : 'pick')
      },
      () => setAuth('out'),
    )

  useEffect(() => {
    checkSession()
    // A 401 (gate session expired) shows the login screen; a missing profile shows the picker.
    const onAuthRequired = () => setAuth('out')
    const onProfileRequired = () => setAuth('pick')
    window.addEventListener(AUTH_REQUIRED_EVENT, onAuthRequired)
    window.addEventListener(PROFILE_REQUIRED_EVENT, onProfileRequired)
    return () => {
      window.removeEventListener(AUTH_REQUIRED_EVENT, onAuthRequired)
      window.removeEventListener(PROFILE_REQUIRED_EVENT, onProfileRequired)
    }
  }, [])

  // Open events due within 3 days (overdue included), shown as a count on the Upcoming tab.
  const [dueSoon, setDueSoon] = useState(0)
  useEffect(() => {
    if (auth !== 'in') return
    api.listAllEvents().then(
      (events) => setDueSoon(events.filter((e) => !e.done && e.due_at && daysUntil(e.due_at) <= 3).length),
      () => setDueSoon(0),
    )
  }, [auth, tab, profile?.id])

  async function logout() {
    await api.logout().catch(() => null)
    setProfile(null)
    setAuth('out')
  }

  async function switchProfile() {
    await api.clearProfile().catch(() => null)
    setProfile(null)
    setTab('applications')
    setAuth('pick')
  }

  const header = (
    <header className="sign">
      <CropIcon stage="interviewing" size={40} />
      <h1>Application Tracker</h1>
      <CropIcon stage="offer" size={40} />
    </header>
  )

  if (auth !== 'in' || !profile) {
    return (
      <div className="app">
        {header}
        {auth === 'out' && <Login onLoggedIn={checkSession} />}
        {auth === 'pick' && (
          <ProfilePicker
            onPicked={(p) => {
              setProfile(p)
              setAuth('in')
            }}
          />
        )}
      </div>
    )
  }

  return (
    <ProfileContext.Provider value={profile}>
      <div className="app">
        {header}

        <div className="farmer-bar">
          <span>
            Farmer: <strong>{profile.name}</strong>
          </span>
          <button className="btn btn--small" onClick={() => setShowSettings(true)}>
            Settings
          </button>
          <button className="btn btn--small" onClick={switchProfile}>
            Switch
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

        {/* Keyed by profile so every view reloads its data after a switch. */}
        <main key={profile.id}>
          {tab === 'applications' && (
            <>
              <ApplicationsView />
              <CropGuide />
            </>
          )}

          {tab === 'dashboard' && <DashboardView />}
          {tab === 'upcoming' && <UpcomingView />}
          {tab === 'practice' && <PracticeView />}
        </main>

        {showSettings && (
          <Modal title="Settings" onClose={() => setShowSettings(false)}>
            <SettingsForm
              profile={profile}
              onSaved={(p) => {
                setProfile(p)
                setShowSettings(false)
              }}
            />
          </Modal>
        )}
      </div>
    </ProfileContext.Provider>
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


export default App
