import type { AppEvent, Application, ApplicationInput, AutofillResult, EventInput, HistoryEntry } from './types'

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: { 'content-type': 'application/json', ...init?.headers },
  })
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new Error(body?.error ?? `Request failed (${res.status})`)
  }
  return res.status === 204 ? (undefined as T) : res.json()
}

const send = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) })

export const api = {
  listApplications: () => request<Application[]>('/applications'),
  createApplication: (data: ApplicationInput) => request<Application>('/applications', send('POST', data)),
  updateApplication: (id: number, data: ApplicationInput) => request<Application>(`/applications/${id}`, send('PATCH', data)),
  deleteApplication: (id: number) => request<void>(`/applications/${id}`, { method: 'DELETE' }),
  getHistory: (id: number) => request<HistoryEntry[]>(`/applications/${id}/history`),

  listEvents: (applicationId: number) => request<AppEvent[]>(`/events?application_id=${applicationId}`),
  createEvent: (data: EventInput) => request<AppEvent>('/events', send('POST', data)),
  updateEvent: (id: number, data: EventInput) => request<AppEvent>(`/events/${id}`, send('PATCH', data)),
  deleteEvent: (id: number) => request<void>(`/events/${id}`, { method: 'DELETE' }),

  features: () => request<{ claude: boolean }>('/features'),
  autofill: (input: { url: string } | { text: string }) => request<AutofillResult>('/autofill', send('POST', input)),
}
