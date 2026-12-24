import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { json } from '../_shared/http.ts'
import { rejectIdentity } from '../_shared/practice-identity.ts'
import { FSRS_COLUMNS, type FsrsRow, fromCard, reviewRow } from './fsrs-scheduler.ts'
import { badRequest, serverError } from './vocab-card-row.ts'
import { isUuid, parseRating, parseReps } from './vocab-input.ts'

const reviewConflict = () =>
  json({ error: 'review_conflict', message: 'Thẻ này vừa được chấm ở lần gửi khác.' }, 409)

export async function handleReview(
  admin: SupabaseClient,
  studentId: string,
  body: Record<string, unknown>,
): Promise<Response> {
  if (!isUuid(body.cardId)) return badRequest('cardId không hợp lệ.')
  const rating = parseRating(body.rating)
  if (!rating.ok) return badRequest(rating.message)
  const reps = parseReps(body.reps)
  if (!reps.ok) return badRequest(reps.message)

  const { data, error } = await admin
    .from('vocab_cards')
    .select(`id, ${FSRS_COLUMNS}`)
    .eq('id', body.cardId)
    .eq('student_id', studentId)
    .maybeSingle()
  if (error) return serverError('review', error)
  // Foreign and missing cards share the generic 403.
  if (!data) return rejectIdentity()
  const row = data as unknown as FsrsRow
  if (row.reps !== reps.value) return reviewConflict()

  const now = new Date()
  const { next, intervalSeconds } = reviewRow(row, rating.value, now)
  const { data: updated, error: updateError } = await admin
    .from('vocab_cards')
    .update({ ...fromCard(next), updated_at: now.toISOString() })
    .eq('id', row.id)
    .eq('student_id', studentId)
    // Compare-and-set on the reps the client saw: a double tap or a retry after timeout cannot grade twice.
    .eq('reps', reps.value)
    .select('id')
  if (updateError) return serverError('review', updateError)
  if (!updated || updated.length === 0) return reviewConflict()

  // Best-effort review log for home progress: a failed insert must never fail the review itself.
  const { error: eventError } = await admin
    .from('vocab_review_events')
    .insert({ student_id: studentId, card_id: row.id, reviewed_at: now.toISOString() })
  if (eventError) console.error(`vocab review: ghi nhat ky loi ${eventError.code ?? '?'}`)

  return json({
    card: { id: row.id, dueAt: next.dueAt.toISOString(), state: next.state, reps: next.reps, intervalSeconds },
  })
}
