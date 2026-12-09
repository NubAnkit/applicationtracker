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
  company_domain: string | null // website override for the logo; guessed when empty
  salary: string | null // display text, e.g. "$150k – $190k" or "$50 – $60/hr"
  created_at: string // UTC "YYYY-MM-DD HH:MM:SS"
  updated_at: string
  next_due_at: string | null // earliest open event date
}

export type ApplicationInput = Partial<Omit<Application, 'id' | 'created_at' | 'updated_at' | 'next_due_at'>>

// An existing application that matches one being planted: same link (certain) or same company and title (likely).
export type SimilarApplication = Pick<Application, 'id' | 'company' | 'position' | 'link' | 'status' | 'applied_date'> & {
  match: 'link' | 'title'
}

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
  fields: Pick<ApplicationInput, 'company' | 'position' | 'location' | 'work_mode' | 'salary'>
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
  // Job board matching (comma-separated)
  interest_keywords: string | null
  exclude_keywords: string | null
  target_locations: string | null
}

export interface Contact {
  id: number
  name: string
  company: string | null // required for new contacts; older ones may have none
  role: string | null
  link: string | null // profile URL or email address
  last_contacted_on: string | null // YYYY-MM-DD
  notes: string | null
  created_at: string
  updated_at: string
}

export type ContactInput = Partial<Omit<Contact, 'id' | 'created_at' | 'updated_at'>>

// A posting saved to apply to later (the Seed Bag).
export interface SavedLink {
  id: number
  url: string
  company: string | null
  position: string | null
  created_at: string
}

// One role from a company's job board, with why it was or wasn't picked.
export interface BoardJob {
  id: string
  title: string
  team: string | null
  location: string | null
  workplace: 'remote' | 'hybrid' | 'onsite' | null
  posted: string | null
  type: string | null
  url: string
  relevant: boolean
  score: number | null
  reason: string | null
  skip: 'location' | 'title' | 'match' | null
  saved: boolean
  applied: boolean
  similar: SimilarJob | null // same company and title already tracked under another link
}

// A saved link or application that looks like the same job (matched on company and title, not link).
export interface SimilarJob {
  kind: 'saved' | 'applied'
  company: string | null
  position: string | null
  url?: string | null
}

export interface BoardResult {
  company: string
  source: 'ashby' | 'greenhouse' | 'lever'
  total: number
  ranked: 'claude' | 'keywords'
  note: string | null
  jobs: BoardJob[]
}


// An uploaded resume (the file itself is fetched from /api/resumes/:id/file).
export interface Resume {
  id: number
  filename: string
  mime: string
  size: number // bytes
  uploaded_at: string // UTC "YYYY-MM-DD HH:MM:SS"
}
