import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { json } from '../_shared/http.ts'
import { serverError } from './vocab-card-row.ts'

type CountRow = { exam_id: string; card_count: number }

export async function handleExamCounts(admin: SupabaseClient, studentId: string): Promise<Response> {
  const { data, error } = await admin.rpc('vocab_exam_counts', { p_student_id: studentId })
  if (error) return serverError('exam-counts', error)
  return json({
    counts: ((data ?? []) as CountRow[]).map((r) => ({ examId: r.exam_id, count: r.card_count })),
  })
}
