// Pipeline stages, each paired with a crop-growth metaphor.
// Keep keys in sync with STATUSES in server/server.js.

export type StageKey =
  | 'wishlist'
  | 'applied'
  | 'oa'
  | 'screen'
  | 'interviewing'
  | 'offer'
  | 'rejected'
  | 'ghosted'
  | 'withdrawn'

export interface Stage {
  key: StageKey
  label: string
  crop: string
  closed: boolean
}

export const STAGES: Stage[] = [
  { key: 'wishlist', label: 'Wishlist', crop: 'Seed packet', closed: false },
  { key: 'applied', label: 'Applied', crop: 'Seed planted', closed: false },
  { key: 'oa', label: 'OA', crop: 'Sprout', closed: false },
  { key: 'screen', label: 'Recruiter Screen', crop: 'Seedling', closed: false },
  { key: 'interviewing', label: 'Interviewing', crop: 'Growing plant', closed: false },
  { key: 'offer', label: 'Offer', crop: 'Harvest', closed: true },
  { key: 'rejected', label: 'Rejected', crop: 'Withered', closed: true },
  { key: 'ghosted', label: 'Ghosted', crop: 'Weeds', closed: true },
  { key: 'withdrawn', label: 'Withdrawn', crop: 'Empty plot', closed: true },
]

export const STAGE_BY_KEY = Object.fromEntries(STAGES.map((s) => [s.key, s])) as Record<StageKey, Stage>
