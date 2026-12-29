import { DefaultScheduler } from 'npm:ts-fsrs@6.0.1'

// Scheduler config is not persisted: every call must use this one instance (FSRS-6 defaults, fuzz off).
const scheduler = await DefaultScheduler({ version: 'FSRS-6' })

export type Grade = 1 | 2 | 3 | 4

export const FSRS_COLUMNS =
  'due_at, stability, difficulty, state, schedule_status, last_review_at, reps, lapses, scheduled_days, learning_step'

export type FsrsRow = {
  id: string
  due_at: string
  stability: number
  difficulty: number
  state: number
  schedule_status: string
  last_review_at: string | null
  reps: number
  lapses: number
  scheduled_days: number
  learning_step: number
}

export type SchedulerCard = ReturnType<typeof scheduler.review>['card']

// ts-fsrs rejects ISO strings with SRSSchemaError: dates from the row must become real Date objects.
function toCard(r: FsrsRow) {
  return {
    cardId: r.id,
    dueAt: new Date(r.due_at),
    stability: r.stability,
    difficulty: r.difficulty,
    state: r.state,
    scheduleStatus: r.schedule_status,
    lastReviewAt: r.last_review_at ? new Date(r.last_review_at) : null,
    reps: r.reps,
    lapses: r.lapses,
    scheduledDays: r.scheduled_days,
    learningStep: r.learning_step,
  } as Parameters<typeof scheduler.review>[0]['card']
}

export function fromCard(c: SchedulerCard) {
  return {
    due_at: c.dueAt.toISOString(),
    stability: c.stability,
    difficulty: c.difficulty,
    state: c.state,
    schedule_status: c.scheduleStatus,
    last_review_at: c.lastReviewAt ? c.lastReviewAt.toISOString() : null,
    reps: c.reps,
    lapses: c.lapses,
    scheduled_days: c.scheduledDays,
    learning_step: c.learningStep,
  }
}

// Same values as the vocab_cards column defaults: a word without a card schedules like a freshly added one.
export const newFsrsRow = (now: Date): FsrsRow => ({
  id: 'new',
  due_at: now.toISOString(),
  stability: 0,
  difficulty: 0,
  state: 0,
  schedule_status: 'new',
  last_review_at: null,
  reps: 0,
  lapses: 0,
  scheduled_days: 0,
  learning_step: 0,
})

const secondsUntil = (due: Date, now: Date) => Math.max(0, Math.round((due.getTime() - now.getTime()) / 1000))

export function previewIntervals(row: FsrsRow, now: Date): { rating: Grade; intervalSeconds: number }[] {
  return scheduler
    .preview({ card: toCard(row), now })
    .map((r) => ({ rating: r.grade as Grade, intervalSeconds: secondsUntil(r.card.dueAt, now) }))
}

export function reviewRow(row: FsrsRow, rating: Grade, now: Date) {
  const next = scheduler.review({ card: toCard(row), grade: rating, now }).card
  return { next, intervalSeconds: secondsUntil(next.dueAt, now) }
}
