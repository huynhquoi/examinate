/**
 * `action=list` — lịch sử MỌI lượt luyện nghe điền từ của một em, phân trang
 * 20/trang (server-side, `range` + `count: 'exact'` — dùng CHUNG cách phân trang
 * với `practice_hub_page`). KHÔNG lọc `is_disabled` — xem lại lượt ĐÃ NỘP không đi
 * qua cổng đó (§8, cùng quyết định đã chốt ở `practice-history/detail-action.ts`).
 *
 * Truy vấn TÁCH RIÊNG cho tên đề + part/order_index của group (không dùng cú pháp
 * embed-resource `exams(title)`/`question_groups(...)` của PostgREST) — cùng
 * khuôn `practice-history/list-action.ts`: hình dạng object/mảng embed-resource
 * trả về phụ thuộc quan hệ FK, dễ vỡ nếu sau này thêm FK thứ hai. Gộp trong JS
 * luôn tường minh.
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { json } from '../_shared/http.ts'

const PAGE_SIZE = 20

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
): Promise<Response> {
  const pageNum = typeof page === 'number' && Number.isInteger(page) && page > 0 ? page : 1
  const from = (pageNum - 1) * PAGE_SIZE
  const to = from + PAGE_SIZE - 1

  const { data, error, count } = await admin
    .from('dictation_attempts')
    .select(
      'id, exam_id, group_id, correct_count, blanks_total, duration_seconds, submitted_at',
      { count: 'exact' },
    )
    .eq('student_id', studentId)
    .order('submitted_at', { ascending: false })
    .range(from, to)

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
    pageSize: PAGE_SIZE,
    total: count ?? 0,
  })
}
