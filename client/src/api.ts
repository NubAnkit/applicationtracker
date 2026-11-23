import type {
  AppEvent,
  Application,
  ApplicationInput,
  AutofillResult,
  EventInput,
  HistoryEntry,
  PracticeAttempt,
  PracticeProblem,
  Profile,
} from './types'

export const AUTH_REQUIRED_EVENT = 'auth-required'
export const PROFILE_REQUIRED_EVENT = 'profile-required'

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: { 'content-type': 'application/json', ...init?.headers },
  })
  if (!res.ok) {
    // Session missing or expired: tell the app to show the login screen.
    if (res.status === 401 && path !== '/login') window.dispatchEvent(new Event(AUTH_REQUIRED_EVENT))
    const body = await res.json().catch(() => null)
    // No profile picked (e.g. the cookie expired): show the profile picker.
    if (res.status === 403 && body?.code === 'profile_required') window.dispatchEvent(new Event(PROFILE_REQUIRED_EVENT))
    throw new Error(body?.error ?? `Request failed (${res.status})`)
  }
  return res.status === 204 ? (undefined as T) : res.json()
}

const send = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) })

interface Session {
  authenticated: boolean
  authEnabled?: boolean
  profile?: Profile | null
}

export const api = {
  session: () => request<Session>('/session'),
  login: (password: string) => request<Session>('/login', send('POST', { password })),
  logout: () => request<Session>('/logout', { method: 'POST' }),

  listProfiles: () => request<Pick<Profile, 'id' | 'name'>[]>('/profiles'),
  createProfile: (name: string) => request<Profile>('/profiles', send('POST', { name })),
  selectProfile: (id: number) => request<Profile>('/profile', send('POST', { id })),
  clearProfile: () => request<void>('/profile', { method: 'DELETE' }),
  me: () => request<Profile>('/me'),
  updateMe: (data: Partial<Pick<Profile, 'name' | 'default_position' | 'default_account_email'>>) => request<Profile>('/me', send('PATCH', data)),

  listApplications: () => request<Application[]>('/applications'),
  createApplication: (data: ApplicationInput) => request<Application>('/applications', send('POST', data)),
  updateApplication: (id: number, data: ApplicationInput) => request<Application>(`/applications/${id}`, send('PATCH', data)),
  deleteApplication: (id: number) => request<void>(`/applications/${id}`, { method: 'DELETE' }),
  getHistory: (id: number) => request<HistoryEntry[]>(`/applications/${id}/history`),
  getAllHistory: () => request<HistoryEntry[]>('/history'),

  listEvents: (applicationId: number) => request<AppEvent[]>(`/events?application_id=${applicationId}`),
  listAllEvents: () => request<AppEvent[]>('/events'),
  createEvent: (data: EventInput) => request<AppEvent>('/events', send('POST', data)),
  updateEvent: (id: number, data: EventInput) => request<AppEvent>(`/events/${id}`, send('PATCH', data)),
  deleteEvent: (id: number) => request<void>(`/events/${id}`, { method: 'DELETE' }),

  listPractice: () => request<{ problems: PracticeProblem[]; attempts: PracticeAttempt[] }>('/practice'),
  importPractice: (text: string) => request<{ added: number; skipped: number; errors: string[] }>('/practice/import', send('POST', { text })),
  updateAttempt: (id: number, data: Partial<Pick<PracticeAttempt, 'guess_correct' | 'result'>>) =>
    request<PracticeAttempt>(`/practice/attempts/${id}`, send('PATCH', data)),
  deleteAttempt: (id: number) => request<void>(`/practice/attempts/${id}`, { method: 'DELETE' }),

  features: () => request<{ claude: boolean }>('/features'),
  autofill: (input: { url: string } | { text: string }) => request<AutofillResult>('/autofill', send('POST', input)),
}
