import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'

export async function ownsExam(
  admin: SupabaseClient,
  examId: string,
  teacherId: string,
): Promise<boolean> {
  // Ownership check must pass before any teacher action on an exam.
  const { data, error } = await admin
    .from('exams')
    .select('id')
    .eq('id', examId)
    .eq('created_by', teacherId)
    .maybeSingle()

  if (error) {
    console.error(`ownsExam: query thất bại — ${error.message}`)
    return false
  }
  return data !== null
}
