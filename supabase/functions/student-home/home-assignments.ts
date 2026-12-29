import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'

type AssignmentRow = {
  id: string
  kind: string
  target_id: string
  target_name: string
  parts: number[] | null
  new_words: number | null
  words_learned: number | null
  due_at: string
  completed_at: string | null
  status: string
}

export async function loadHomeAssignments(admin: SupabaseClient, studentId: string): Promise<unknown> {
  const { data, error } = await admin.rpc('student_assignments', { p_student_id: studentId })
  // Null hides the section: a failed read (or functions deployed before db push) must not 500 the home page.
  if (error) {
    console.error(`student-home: doc bai giao loi ${error.code ?? '?'}`)
    return null
  }
  return (data as AssignmentRow[]).map((a) => ({
    id: a.id,
    kind: a.kind,
    targetId: a.target_id,
    targetName: a.target_name,
    parts: a.parts,
    newWords: a.new_words,
    wordsLearned: a.words_learned,
    dueAt: a.due_at,
    completedAt: a.completed_at,
    status: a.status,
  }))
}
