import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { json, UUID_RE } from '../_shared/http.ts'

const PAGE_SIZE = 20
// One exam has 54 listening groups; enough rows for per-group progress without paging.
const EXAM_PAGE_SIZE = 500

type AttemptRow = {
  id: string
  exam_id: string
  group_id: string
  correct_count: number
  blanks_total: number
  duration_seconds: number
  submitted_at: string
}

export async function handleList(
  admin: SupabaseClient,
  studentId: string,
  page: unknown,
  examId: unknown,
): Promise<Response> {
  if (examId !== undefined && examId !== null && (typeof examId !== 'string' || !UUID_RE.test(examId))) {
    return json({ error: 'bad_request', message: 'examId không hợp lệ.' }, 400)
  }
  const byExam = typeof examId === 'string'
  const pageSize = byExam ? EXAM_PAGE_SIZE : PAGE_SIZE
  const pageNum = typeof page === 'number' && Number.isInteger(page) && page > 0 ? page : 1
  const from = (pageNum - 1) * pageSize
  const to = from + pageSize - 1

  let query = admin
    .from('dictation_attempts')
    .select(
      'id, exam_id, group_id, correct_count, blanks_total, duration_seconds, submitted_at',
      { count: 'exact' },
    )
    .eq('student_id', studentId)
  if (byExam) query = query.eq('exam_id', examId)

  const { data, error, count } = await query.order('submitted_at', { ascending: false }).range(from, to)

  if (error) {
    console.error(`dictation-history/list: doc dictation_attempts loi ${error.code ?? '?'}`)
    return json({ error: 'server_error' }, 500)
  }
  const rows = (data ?? []) as AttemptRow[]

  const examIds = [...new Set(rows.map((r) => r.exam_id))]
  const groupIds = [...new Set(rows.map((r) => r.group_id))]

  const [examsRes, groupsRes] = await Promise.all([
    examIds.length > 0
      ? admin.from('exams').select('id, title').in('id', examIds)
      : Promise.resolve({ data: [] as { id: string; title: string }[], error: null }),
    groupIds.length > 0
      ? admin.from('question_groups').select('id, part, order_index').in('id', groupIds)
      : Promise.resolve({ data: [] as { id: string; part: number; order_index: number }[], error: null }),
  ])
  if (examsRes.error || groupsRes.error) {
    console.error('dictation-history/list: doc exams/question_groups loi')
    return json({ error: 'server_error' }, 500)
  }

  const titleByExam = new Map((examsRes.data ?? []).map((e) => [e.id, e.title]))
  const groupById = new Map((groupsRes.data ?? []).map((g) => [g.id, g]))

  return json({
    attempts: rows.map((r) => {
      const group = groupById.get(r.group_id)
      return {
        id: r.id,
        examId: r.exam_id,
        examTitle: titleByExam.get(r.exam_id) ?? '',
        part: group?.part ?? 0,
        orderIndex: group?.order_index ?? 0,
        correctCount: r.correct_count,
        blanksTotal: r.blanks_total,
        durationSeconds: r.duration_seconds,
        submittedAt: r.submitted_at,
      }
    }),
    page: pageNum,
    pageSize,
    total: count ?? 0,
  })
}
