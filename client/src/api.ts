import type {
  AppEvent,
  Application,
  ApplicationInput,
  AutofillResult,
  BoardResult,
  Contact,
  ContactInput,
  EventInput,
  HistoryEntry,
  PracticeAttempt,
  PracticeProblem,
  Resume,
  SavedLink,
  Settings,
  SimilarApplication,
  SimilarJob,
} from './types'

export const AUTH_REQUIRED_EVENT = 'auth-required'

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: { 'content-type': 'application/json', ...init?.headers },
  })
  if (!res.ok) {
    // Session missing or expired: tell the app to show the login screen.
    if (res.status === 401 && path !== '/login') window.dispatchEvent(new Event(AUTH_REQUIRED_EVENT))
    const body = await res.json().catch(() => null)
    throw new Error(body?.error ?? `Request failed (${res.status})`)
  }
  return res.status === 204 ? (undefined as T) : res.json()
}

const send = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) })

// What the add form knows about the job it's planting, for finding ones already tracked.
interface SimilarQuery {
  company?: string | null
  position?: string | null
  link?: string | null
}
const similarParams = (q: SimilarQuery) => new URLSearchParams({ company: q.company ?? '', position: q.position ?? '', link: q.link ?? '' })

interface Session {
  authenticated: boolean
  authEnabled?: boolean
}

export const api = {
  session: () => request<Session>('/session'),
  login: (password: string) => request<Session>('/login', send('POST', { password })),
  logout: () => request<Session>('/logout', { method: 'POST' }),

  getSettings: () => request<Settings>('/settings'),
  updateSettings: (data: Partial<Settings>) => request<Settings>('/settings', send('PATCH', data)),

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

  listResumes: () => request<Resume[]>('/resumes'),
  // Sent as the raw file; the server checks it's a PDF or .docx by its first bytes.
  uploadResume: (file: File) =>
    request<Resume>('/resumes', {
      method: 'POST',
      body: file,
      headers: { 'content-type': file.type || 'application/octet-stream', 'x-filename': encodeURIComponent(file.name) },
    }),
  deleteResume: (id: number) => request<void>(`/resumes/${id}`, { method: 'DELETE' }),
  resumeFileUrl: (id: number, download = false) => `/api/resumes/${id}/file${download ? '?download' : ''}`,

  listSavedLinks: () => request<SavedLink[]>('/saved-links'),
  saveLinks: (text: string) =>
    request<{ added: number; skipped: number; rateLimited: number; similar: SimilarJob[] }>('/saved-links', send('POST', { text })),
  saveLinkList: (links: { url: string; company: string; position: string }[]) =>
    request<{ added: number; skipped: number }>('/saved-links', send('POST', { links })),
  browseBoard: (url: string) => request<BoardResult>('/job-board', send('POST', { url })),
  boardStatus: (urls: string[]) => request<{ saved: string[]; applied: string[] }>('/job-board/status', send('POST', { urls })),
  deleteSavedLink: (id: number) => request<void>(`/saved-links/${id}`, { method: 'DELETE' }),

  listContacts: () => request<Contact[]>('/contacts'),
  createContact: (data: ContactInput) => request<Contact>('/contacts', send('POST', data)),
  updateContact: (id: number, data: ContactInput) => request<Contact>(`/contacts/${id}`, send('PATCH', data)),
  deleteContact: (id: number) => request<void>(`/contacts/${id}`, { method: 'DELETE' }),

  listPractice: () => request<{ problems: PracticeProblem[]; attempts: PracticeAttempt[] }>('/practice'),
  importPractice: (text: string) => request<{ added: number; skipped: number; errors: string[] }>('/practice/import', send('POST', { text })),
  updateAttempt: (id: number, data: Partial<Pick<PracticeAttempt, 'guess_correct' | 'result'>>) =>
    request<PracticeAttempt>(`/practice/attempts/${id}`, send('PATCH', data)),
  deleteAttempt: (id: number) => request<void>(`/practice/attempts/${id}`, { method: 'DELETE' }),

  usage: () => request<{ month_usd: number; month_calls: number; total_usd: number; total_calls: number; since: string | null }>('/usage'),
  autofill: (input: { url: string }) => request<AutofillResult>('/autofill', send('POST', input)),
  similarSavedLinks: (q: SimilarQuery) => request<SavedLink[]>(`/saved-links/similar?${similarParams(q)}`),
  similarApplications: (q: SimilarQuery) => request<SimilarApplication[]>(`/applications/similar?${similarParams(q)}`),
}
