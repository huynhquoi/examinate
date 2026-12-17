import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { buildDictationReviewPayload } from '../_shared/dictation-review-payload.ts'
import { json, UUID_RE } from '../_shared/http.ts'
import { rejectIdentity } from '../_shared/practice-identity.ts'
import { signMediaPaths } from '../_shared/signed-urls.ts'

export async function handleDetail(
  admin: SupabaseClient,
  studentId: string,
  attemptId: unknown,
): Promise<Response> {
  if (typeof attemptId !== 'string' || !UUID_RE.test(attemptId)) {
    return rejectIdentity()
  }

  const { data: row, error } = await admin
    .from('dictation_attempts')
    .select(
      'id, student_id, exam_id, group_id, marked_text, answers, blanks_total, correct_count, duration_seconds, submitted_at',
    )
    .eq('id', attemptId)
    .maybeSingle()

  if (error) {
    console.error(`dictation-history/detail: doc dictation_attempts loi ${error.code ?? '?'}`)
    return json({ error: 'server_error' }, 500)
  }
  // Another student's attempt gets the same generic 403 as a missing one.
  if (!row || row.student_id !== studentId) return rejectIdentity()

  const [examRes, groupRes] = await Promise.all([
    admin.from('exams').select('title').eq('id', row.exam_id).maybeSingle(),
    admin.from('question_groups').select('audio_url, image_url').eq('id', row.group_id).maybeSingle(),
  ])
  if (examRes.error || groupRes.error) {
    console.error('dictation-history/detail: doc exams/question_groups loi')
    return json({ error: 'server_error' }, 500)
  }

  const audioUrl = groupRes.data?.audio_url ?? null
  const imageUrl = groupRes.data?.image_url ?? null
  const signed = await signMediaPaths([audioUrl, imageUrl].filter((p): p is string => p !== null))

  return json({
    ...buildDictationReviewPayload(row),
    examId: row.exam_id,
    groupId: row.group_id,
    examTitle: examRes.data?.title ?? '',
    audioPath: audioUrl !== null ? (signed.get(audioUrl) ?? null) : null,
    imagePath: imageUrl !== null ? (signed.get(imageUrl) ?? null) : null,
  })
}
