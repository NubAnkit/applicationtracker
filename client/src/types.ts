import type { StageKey } from './stages'

export type WorkMode = 'remote' | 'hybrid' | 'onsite'
export type EventType = 'oa' | 'interview' | 'deadline' | 'other'

export interface Application {
  id: number
  company: string
  position: string
  location: string | null
  work_mode: WorkMode | null
  link: string | null
  status: StageKey
  applied_date: string | null // YYYY-MM-DD
  notes: string | null
  account_email: string | null
  created_at: string // UTC "YYYY-MM-DD HH:MM:SS"
  updated_at: string
  next_due_at: string | null // earliest open event date
}

export type ApplicationInput = Partial<Omit<Application, 'id' | 'created_at' | 'updated_at' | 'next_due_at'>>

export interface HistoryEntry {
  id: number
  application_id: number
  status: StageKey
  changed_at: string
}

export interface AppEvent {
  id: number
  application_id: number
  type: EventType
  title: string
  due_at: string | null // YYYY-MM-DD
  done: number
}

export interface AutofillResult {
  source: 'greenhouse' | 'jobposting' | 'page-title' | 'claude'
  fields: Pick<ApplicationInput, 'company' | 'position' | 'location' | 'work_mode'>
  deadline: string | null // YYYY-MM-DD
}

export type EventInput = Partial<Omit<AppEvent, 'id' | 'done'>> & { done?: boolean }

export const WORK_MODES: { key: WorkMode; label: string }[] = [
  { key: 'remote', label: 'Remote' },
  { key: 'hybrid', label: 'Hybrid' },
  { key: 'onsite', label: 'On-site' },
]

export const EVENT_TYPES: { key: EventType; label: string }[] = [
  { key: 'oa', label: 'OA' },
  { key: 'interview', label: 'Interview' },
  { key: 'deadline', label: 'Deadline' },
  { key: 'other', label: 'Other' },
]

export type PracticeResult = 'alone' | 'hints' | 'solution'

export interface PracticeProblem {
  id: number
  name: string
  topic: string | null
  created_at: string
}

export interface PracticeAttempt {
  id: number
  problem_id: number
  attempted_on: string // YYYY-MM-DD
  guessed_pattern: string | null
  actual_pattern: string | null
  result: PracticeResult
  hints: number | null
  guess_correct: number | null // 1 right, 0 wrong, null unknown
  takeaway: string | null
}

export interface Settings {
  default_position: string | null
  default_account_email: string | null
}

export type ContactStatus = 'to_contact' | 'reached_out' | 'replied' | 'talked' | 'referred' | 'no_response'
export type ContactRelationship = 'recruiter' | 'employee' | 'alumni' | 'hiring_manager' | 'friend' | 'other'
export type ContactChannel = 'linkedin' | 'email' | 'text' | 'in_person' | 'other'

export interface Contact {
  id: number
  name: string
  company: string | null
  role: string | null
  relationship: ContactRelationship | null
  channel: ContactChannel | null
  link: string | null // profile URL or email address
  status: ContactStatus
  last_contacted_on: string | null // YYYY-MM-DD
  follow_up_on: string | null // YYYY-MM-DD
  application_id: number | null
  notes: string | null
  created_at: string
  updated_at: string
}

export type ContactInput = Partial<Omit<Contact, 'id' | 'created_at' | 'updated_at'>>

export const CONTACT_STATUSES: { key: ContactStatus; label: string; open: boolean }[] = [
  { key: 'to_contact', label: 'To reach out', open: true },
  { key: 'reached_out', label: 'Reached out', open: true },
  { key: 'replied', label: 'Replied', open: true },
  { key: 'talked', label: 'Talked', open: true },
  { key: 'referred', label: 'Referred', open: false },
  { key: 'no_response', label: 'No response', open: false },
]

export const CONTACT_RELATIONSHIPS: { key: ContactRelationship; label: string }[] = [
  { key: 'recruiter', label: 'Recruiter' },
  { key: 'employee', label: 'Employee' },
  { key: 'alumni', label: 'Alumni' },
  { key: 'hiring_manager', label: 'Hiring manager' },
  { key: 'friend', label: 'Friend / family' },
  { key: 'other', label: 'Other' },
]

export const CONTACT_CHANNELS: { key: ContactChannel; label: string }[] = [
  { key: 'linkedin', label: 'LinkedIn' },
  { key: 'email', label: 'Email' },
  { key: 'text', label: 'Text' },
  { key: 'in_person', label: 'In person' },
  { key: 'other', label: 'Other' },
]

