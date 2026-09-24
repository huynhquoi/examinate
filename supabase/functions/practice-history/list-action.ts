/**
 * `action=list` — lịch sử MỌI lượt luyện tập của một em, kể cả lượt CHƯA NỘP (bỏ
 * dở) — thông tin thật (em ấy đã mở rồi bỏ), cùng khuôn `practice_history` phía GV
 * (`src/features/teacher/use-practice-stats.ts`).
 *
 * `.limit(200)`: luyện tập làm lại vô hạn, không cap thì một em luyện nhiều năm kéo
 * về một mảng không giới hạn (egress phình, phase 02 Risk Assessment).
 *
 * Rows snake_case khớp Y NGUYÊN `PracticeAttemptRow`
 * (`src/features/teacher/use-practice-stats.ts`) để P4 dùng lại bảng đã có, không
 * cần hàm map riêng.
 *
 * Truy vấn TÁCH RIÊNG cho tên đề (không dùng cú pháp embed-resource
 * `exams(title)` của PostgREST) — cùng khuôn `practice-hub`: hình dạng object/mảng
 * mà embed-resource trả về phụ thuộc quan hệ FK và dễ vỡ nếu sau này thêm FK thứ
 * hai tới `exams`. Gộp trong JS thì luôn tường minh.
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { json, UUID_RE } from '../_shared/http.ts'

type AttemptRow = {
  id: string
  exam_id: string
  scope: 'full' | 'part'
  parts: number[] | null
  started_at: string
  submitted_at: string | null
  raw_correct: number | null
  raw_total: number | null
  total_score: number | null
  duration_seconds: number | null
}

export async function handleList(
  admin: SupabaseClient,
  studentId: string,
  examId: unknown,
): Promise<Response> {
  if (
    examId !== undefined &&
    examId !== null &&
    (typeof examId !== 'string' || !UUID_RE.test(examId))
  ) {
    return json({ error: 'bad_request', message: 'examId không hợp lệ.' }, 400)
  }

  let query = admin
    .from('practice_attempts')
    .select(
      'id, exam_id, scope, parts, started_at, submitted_at, raw_correct, raw_total, total_score, duration_seconds',
    )
    .eq('student_id', studentId)
    // `started_at` giờ BẤT BIẾN (phase 03 — không còn reset khi resume lượt dở):
    // lượt mở tuần trước, nộp hôm nay phải lên đầu, nên sắp theo `submitted_at`
    // TRƯỚC (mốc nộp thật), `started_at` chỉ là tiêu chí phụ cho lượt CHƯA nộp
    // (không có `submitted_at` để so).
    .order('submitted_at', { ascending: false, nullsFirst: false })
    .order('started_at', { ascending: false })
    .limit(200)
  if (typeof examId === 'string') query = query.eq('exam_id', examId)

  const { data: attemptData, error: attemptError } = await query
  if (attemptError) {
    console.error(`practice-history/list: doc practice_attempts loi ${attemptError.code ?? '?'}`)
    return json({ error: 'server_error' }, 500)
  }
  const rows = (attemptData ?? []) as AttemptRow[]

  const examIds = [...new Set(rows.map((r) => r.exam_id))]
  let titleByExam = new Map<string, string>()
  if (examIds.length > 0) {
    const { data: examRows, error: examError } = await admin
      .from('exams')
      .select('id, title')
      .in('id', examIds)
    if (examError) {
      console.error(`practice-history/list: doc exams loi ${examError.code ?? '?'}`)
      return json({ error: 'server_error' }, 500)
    }
    titleByExam = new Map((examRows ?? []).map((e) => [e.id as string, e.title as string]))
  }

  return json({
    attempts: rows.map((r) => ({
      attempt_id: r.id,
      exam_id: r.exam_id,
      exam_title: titleByExam.get(r.exam_id) ?? '',
      scope: r.scope,
      parts: r.parts,
      started_at: r.started_at,
      submitted_at: r.submitted_at,
      raw_correct: r.raw_correct,
      raw_total: r.raw_total,
      total_score: r.total_score,
      duration_seconds: r.duration_seconds,
    })),
  })
}
