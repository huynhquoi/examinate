import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'

// Shape mirrors the `student_home_progress` RPC; counts only, never exam content.
export async function loadHomeProgress(admin: SupabaseClient, studentId: string): Promise<unknown> {
  const { data, error } = await admin.rpc('student_home_progress', { p_student_id: studentId })
  // Decoration only: a failed read (or functions deployed before db push) hides the card instead of 500ing the home page.
  if (error) {
    console.error(`student-home: doc tien do loi ${error.code ?? '?'}`)
    return null
  }
  return data
}
