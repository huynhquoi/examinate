import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'

const COLUMNS =
  'id, exam_id, scope, parts, started_at, submitted_at, raw_correct, raw_total, total_score, exams(title, is_disabled)'

type Row = {
  id: string
  exam_id: string
  scope: 'full' | 'part'
  parts: number[] | null
  started_at: string
  submitted_at: string | null
  raw_correct: number | null
  raw_total: number | null
  total_score: number | null
  exams: { title: string; is_disabled: boolean } | null
}

export type HomeLatestAttempt = Omit<Row, 'id' | 'exams'> & {
  attempt_id: string
  exam_title: string
  exam_hidden: boolean
}

function toLatest({ id, exams, ...rest }: Row): HomeLatestAttempt {
  return { ...rest, attempt_id: id, exam_title: exams?.title ?? '', exam_hidden: exams?.is_disabled ?? true }
}

// Two single-row lookups rather than the capped history list, so the newest attempt is never cut off.
export async function loadLatestAttempt(
  admin: SupabaseClient,
  studentId: string,
): Promise<HomeLatestAttempt | null> {
  const [done, doing] = await Promise.all([
    admin
      .from('practice_attempts')
      .select(COLUMNS)
      .eq('student_id', studentId)
      .not('submitted_at', 'is', null)
      .order('submitted_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    admin
      .from('practice_attempts')
      .select(COLUMNS)
      .eq('student_id', studentId)
      .is('submitted_at', null)
      .order('started_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ])
  if (done.error || doing.error) {
    throw new Error(`student-home: doc luot gan nhat loi ${(done.error ?? doing.error)?.code ?? '?'}`)
  }

  const submitted = done.data as Row | null
  const inProgress = doing.data as Row | null
  // An in-progress attempt on a hidden exam cannot be reopened, so it never becomes the CTA.
  const open = inProgress?.exams?.is_disabled === false ? inProgress : null

  if (open && (submitted === null || Date.parse(open.started_at) > Date.parse(submitted.submitted_at ?? ''))) {
    return toLatest(open)
  }
  return submitted ? toLatest(submitted) : null
}
