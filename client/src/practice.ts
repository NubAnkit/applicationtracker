// NeetCode practice: redo schedule, mastery, and pattern-recognition stats.

import { daysUntil, formatDay } from './format'
import type { StageKey } from './stages'
import type { PracticeAttempt, PracticeProblem, PracticeResult } from './types'

export const PRACTICE_TOPICS = [
  'Arrays & Hashing', 'Two Pointers', 'Sliding Window', 'Stack', 'Binary Search', 'Linked List', 'Trees', 'Tries',
  'Heap / Priority Queue', 'Backtracking', 'Graphs', 'Advanced Graphs', '1-D DP', '2-D DP', 'Greedy', 'Intervals',
  'Math & Geometry', 'Bit Manipulation',
]

// The redo rule from the coach log: solution → 1 day, hints → 3, alone → 14.
// Solved alone twice in a row → 30 days.
const REDO_DAYS: Record<PracticeResult, number> = { solution: 1, hints: 3, alone: 14 }
const MASTERED_REDO_DAYS = 30

// Mastery reuses the crop sprites: a problem grows as you keep solving it alone.
const MASTERY: { stage: StageKey; label: string }[] = [
  { stage: 'applied', label: 'Seed (needed solution)' },
  { stage: 'oa', label: 'Sprout (needed hints)' },
  { stage: 'screen', label: 'Seedling (solved alone once)' },
  { stage: 'interviewing', label: 'Growing (alone twice)' },
  { stage: 'offer', label: 'Harvested (alone 3+ times)' },
]

export const resultLabel = (a: Pick<PracticeAttempt, 'result' | 'hints'>) =>
  a.result === 'alone' ? 'Alone' : a.result === 'solution' ? 'Needed solution' : `Hints${a.hints ? ` (${a.hints})` : ''}`

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number)
  const date = new Date(y, m - 1, d + n)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export interface ProblemSummary {
  problem: PracticeProblem
  attempts: PracticeAttempt[] // oldest first
  last: PracticeAttempt
  aloneStreak: number
  mastery: { stage: StageKey; label: string }
  nextRedo: string
  due: boolean
}

export function summarize(problems: PracticeProblem[], attempts: PracticeAttempt[]): ProblemSummary[] {
  const byProblem = new Map<number, PracticeAttempt[]>()
  for (const a of attempts) byProblem.set(a.problem_id, [...(byProblem.get(a.problem_id) ?? []), a])

  const out: ProblemSummary[] = []
  for (const problem of problems) {
    const list = (byProblem.get(problem.id) ?? []).sort((a, b) => a.attempted_on.localeCompare(b.attempted_on) || a.id - b.id)
    if (list.length === 0) continue
    const last = list[list.length - 1]
    let aloneStreak = 0
    for (let i = list.length - 1; i >= 0 && list[i].result === 'alone'; i--) aloneStreak++
    const masteryIndex = aloneStreak > 0 ? Math.min(1 + aloneStreak, 4) : last.result === 'hints' ? 1 : 0
    const nextRedo = addDays(last.attempted_on, aloneStreak >= 2 ? MASTERED_REDO_DAYS : REDO_DAYS[last.result])
    out.push({ problem, attempts: list, last, aloneStreak, mastery: MASTERY[masteryIndex], nextRedo, due: daysUntil(nextRedo) <= 0 })
  }
  return out
}

export interface PracticeStats {
  problems: number
  attempts: number
  soloShare: number | null // problems whose latest attempt was solved alone
  guessAccuracy: number | null
  judgedGuesses: number
  due: number
  byTopic: { topic: string; problems: number; guessAccuracy: number | null; judged: number }[]
}

export function computePracticeStats(summaries: ProblemSummary[]): PracticeStats {
  const all = summaries.flatMap((s) => s.attempts)
  const judged = all.filter((a) => a.guess_correct !== null)
  const accuracy = (list: PracticeAttempt[]) => {
    const j = list.filter((a) => a.guess_correct !== null)
    return j.length ? j.filter((a) => a.guess_correct === 1).length / j.length : null
  }

  const topics = new Map<string, ProblemSummary[]>()
  for (const s of summaries) {
    const t = s.problem.topic ?? 'Other'
    topics.set(t, [...(topics.get(t) ?? []), s])
  }
  const order = (t: string) => (PRACTICE_TOPICS.indexOf(t) + 1 || 99)
  const byTopic = [...topics.entries()]
    .sort(([a], [b]) => order(a) - order(b))
    .map(([topic, list]) => {
      const attempts = list.flatMap((s) => s.attempts)
      return { topic, problems: list.length, guessAccuracy: accuracy(attempts), judged: attempts.filter((a) => a.guess_correct !== null).length }
    })

  return {
    problems: summaries.length,
    attempts: all.length,
    soloShare: summaries.length ? summaries.filter((s) => s.last.result === 'alone').length / summaries.length : null,
    guessAccuracy: accuracy(all),
    judgedGuesses: judged.length,
    due: summaries.filter((s) => s.due).length,
    byTopic,
  }
}

// LeetCode's URL slug for a NeetCode problem name, e.g. "Top K Frequent Elements" → top-k-frequent-elements.
export const leetcodeUrl = (name: string) =>
  `https://leetcode.com/problems/${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}/`

// A message for the Claude coaching Project. It gives the history but never the pattern or takeaway,
// so the redo still tests recognition.
export function coachPrompt(s: ProblemSummary): string {
  const history = s.attempts
    .map((a) => {
      const guess = a.guess_correct === 1 ? 'pattern guess right' : a.guess_correct === 0 ? 'pattern guess wrong' : 'pattern guess not recorded'
      return `- ${formatDay(a.attempted_on)}: ${resultLabel(a).toLowerCase()}, ${guess}`
    })
    .join('\n')
  return `Redo: ${s.problem.name}.\n\nMy history on this problem:\n${history}\n\nDon't remind me of the pattern or my past solution. Start by having me restate the problem and give a brute-force approach.`
}

