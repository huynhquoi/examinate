import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { json, UUID_RE } from '../_shared/http.ts'

// Follows the history rule: no is_disabled gate, scoped to the token's student only.
export async function handlePartStats(
  admin: SupabaseClient,
  studentId: string,
  examId: unknown,
): Promise<Response> {
  if (typeof examId !== 'string' || !UUID_RE.test(examId)) {
    return json({ error: 'bad_request', message: 'examId không hợp lệ.' }, 400)
  }

  const { data, error } = await admin.rpc('practice_exam_part_stats', {
    p_student_id: studentId,
    p_exam_id: examId,
  })
  if (error) {
    console.error(`practice-history/part-stats: rpc loi ${error.code ?? '?'}`)
    return json({ error: 'server_error' }, 500)
  }
  return json(data)
}
