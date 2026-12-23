import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'

export type HomeStats = {
  examsDone: number
  attemptsDone: number
  bestFullScore: number | null
  dictationGroupsDone: number
  vocabDue: number
}

// Counts run in Postgres (head + count), so a long history never meets the 1000-row cap.
export async function loadHomeStats(admin: SupabaseClient, studentId: string): Promise<HomeStats> {
  const [exams, attempts, best, dictation, vocabDue] = await Promise.all([
    admin
      .from('exams')
      .select('id, practice_attempts!inner(id)', { count: 'exact', head: true })
      .eq('practice_attempts.student_id', studentId)
      .not('practice_attempts.submitted_at', 'is', null),
    admin
      .from('practice_attempts')
      .select('id', { count: 'exact', head: true })
      .eq('student_id', studentId)
      .not('submitted_at', 'is', null),
    admin
      .from('practice_attempts')
      .select('total_score')
      .eq('student_id', studentId)
      .not('total_score', 'is', null)
      .order('total_score', { ascending: false })
      .limit(1)
      .maybeSingle(),
    admin
      .from('question_groups')
      .select('id, dictation_attempts!inner(id)', { count: 'exact', head: true })
      .eq('dictation_attempts.student_id', studentId),
    // Every deck, same definition as vocab `due` without a deck: the tile count matches the "Ôn ngay" session.
    admin
      .from('vocab_cards')
      .select('id', { count: 'exact', head: true })
      .eq('student_id', studentId)
      .lte('due_at', new Date().toISOString()),
  ])

  const failed = [exams, attempts, best, dictation, vocabDue].find((r) => r.error !== null)
  if (failed?.error) throw new Error(`student-home: doc thong ke loi ${failed.error.code ?? '?'}`)

  return {
    examsDone: exams.count ?? 0,
    attemptsDone: attempts.count ?? 0,
    bestFullScore: (best.data as { total_score: number } | null)?.total_score ?? null,
    dictationGroupsDone: dictation.count ?? 0,
    vocabDue: vocabDue.count ?? 0,
  }
}
