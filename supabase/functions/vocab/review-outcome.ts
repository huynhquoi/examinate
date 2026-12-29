import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { json } from '../_shared/http.ts'
import type { SchedulerCard } from './fsrs-scheduler.ts'

export const reviewConflict = () =>
  json({ error: 'review_conflict', message: 'Thẻ này vừa được chấm ở lần gửi khác.' }, 409)

export async function finishReview(
  admin: SupabaseClient,
  studentId: string,
  cardId: string,
  rating: 1 | 2 | 3 | 4,
  next: SchedulerCard,
  intervalSeconds: number,
  now: Date,
): Promise<Response> {
  // Best-effort review log for home progress: a failed insert must never fail the review itself.
  const { error } = await admin
    .from('vocab_review_events')
    .insert({ student_id: studentId, card_id: cardId, rating, reviewed_at: now.toISOString() })
  if (error) console.error(`vocab review: ghi nhat ky loi ${error.code ?? '?'}`)

  return json({
    card: { id: cardId, dueAt: next.dueAt.toISOString(), state: next.state, reps: next.reps, intervalSeconds },
  })
}
