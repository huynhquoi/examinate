import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { json } from '../_shared/http.ts'
import { serverError } from './vocab-card-row.ts'

type StatsRow = {
  total: number
  due: number
  learning: number
  remembered: number
  reviewsPerDay: { day: string; count: number }[]
}

export async function handleStats(admin: SupabaseClient, studentId: string): Promise<Response> {
  const { data, error } = await admin.rpc('vocab_stats', { p_student_id: studentId })
  if (error || !data) return serverError('stats', error)
  const s = data as StatsRow
  return json({
    total: s.total,
    due: s.due,
    learning: s.learning,
    remembered: s.remembered,
    reviewsPerDay: s.reviewsPerDay,
  })
}
