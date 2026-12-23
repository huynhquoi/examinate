import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import {
  fetchExamForReview,
  type ExamForClient,
  type ReviewGroup,
  type ReviewQuestion,
} from './exam-payload.ts'
import { filterToParts, LISTENING_PARTS, READING_PARTS } from './exam-sections.ts'
import { signMediaPaths } from './signed-urls.ts'

const ALL_PARTS = [...LISTENING_PARTS, ...READING_PARTS]

export class PracticeReviewDenied extends Error {
  constructor(public readonly reason: 'not_found' | 'forbidden' | 'not_submitted') {
    super(`practice_review_denied:${reason}`)
    this.name = 'PracticeReviewDenied'
  }
}

type AttemptRow = {
  id: string
  student_id: string
  exam_id: string
  scope: 'full' | 'part'
  parts: number[] | null
  submitted_at: string | null
  raw_correct: number | null
  raw_total: number | null
  scaled_listening: number | null
  scaled_reading: number | null
  total_score: number | null
  duration_seconds: number | null
  started_at: string
}

export type PracticeReviewScore = {
  rawCorrect: number | null
  rawTotal: number | null
  scaledListening: number | null
  scaledReading: number | null
  total: number | null
}

function mapAttemptRowToScore(row: AttemptRow): PracticeReviewScore {
  return {
    rawCorrect: row.raw_correct ?? null,
    rawTotal: row.raw_total ?? null,
    scaledListening: row.scaled_listening ?? null,
    scaledReading: row.scaled_reading ?? null,
    total: row.total_score ?? null,
  }
}

export type PracticeReviewPayload = {
  examId: string
  scope: 'full' | 'part'
  parts: number[] | null
  score: PracticeReviewScore
  submittedAt: string | null
  durationSeconds: number | null
  startedAt: string
  groups: Array<
    Omit<ReviewGroup, 'image_url' | 'audio_url'> & {
      image_path: string | null
      audio_path: string | null
    }
  >
  questions: Array<ReviewQuestion & { selected: string | null; isCorrect: boolean | null }>
}

export async function buildPracticeReviewPayload(
  admin: SupabaseClient,
  studentId: string,
  attemptId: string,
): Promise<PracticeReviewPayload> {
  try {
    const { data, error } = await admin
      .from('practice_attempts')
      .select(
        'id, student_id, exam_id, scope, parts, submitted_at, raw_correct, raw_total, ' +
          'scaled_listening, scaled_reading, total_score, duration_seconds, started_at',
      )
      .eq('id', attemptId)
      .maybeSingle()

    if (error) {
      throw new Error(`buildPracticeReviewPayload: doc practice_attempts loi ${error.code ?? '?'}`)
    }
    const row = data as AttemptRow | null
    if (!row) throw new PracticeReviewDenied('not_found')
    // Attempt must belong to the identified student.
    if (row.student_id !== studentId) throw new PracticeReviewDenied('forbidden')
    if (row.submitted_at === null) throw new PracticeReviewDenied('not_submitted')

    const score = mapAttemptRowToScore(row)
    const scope = row.scope
    const parts = row.parts
    const allowedParts = scope === 'full' ? ALL_PARTS : (parts as number[])

    const review = await fetchExamForReview(admin, row.exam_id)

    const filtered = filterToParts(review as unknown as ExamForClient, allowedParts) as unknown as {
      groups: ReviewGroup[]
      questions: ReviewQuestion[]
    }

    const mediaPaths = filtered.groups
      .flatMap((g) => [g.image_url, g.audio_url])
      .filter((u): u is string => u !== null)
    const signed = await signMediaPaths(mediaPaths)

    const { data: savedAnswers, error: savedError } = await admin
      .from('practice_answers')
      .select('question_id, selected, is_correct')
      .eq('attempt_id', attemptId)
    if (savedError) {
      throw new Error(`buildPracticeReviewPayload: doc practice_answers loi ${savedError.code ?? '?'}`)
    }
    const answerByQuestion = new Map((savedAnswers ?? []).map((a) => [a.question_id, a]))

    return {
      examId: row.exam_id,
      scope,
      parts,
      score,
      submittedAt: row.submitted_at,
      durationSeconds: row.duration_seconds,
      startedAt: row.started_at,
      groups: filtered.groups.map(({ image_url, audio_url, ...rest }) => ({
        ...rest,
        image_path: image_url !== null ? (signed.get(image_url) ?? null) : null,
        audio_path: audio_url !== null ? (signed.get(audio_url) ?? null) : null,
      })),
      questions: filtered.questions.map((q) => {
        const a = answerByQuestion.get(q.id)
        return {
          ...q,
          selected: a?.selected ?? null,
          isCorrect: a?.is_correct ?? null,
        }
      }),
    }
  } catch (err) {
    throw err
  }
}
