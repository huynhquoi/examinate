/**
 * `action=detail` — kết quả MỘT lượt luyện nghe điền từ, dựng từ SNAPSHOT
 * (`marked_text` + `answers`) qua `buildDictationReviewPayload` — KHÔNG đọc lại
 * `question_groups.dictation_template`/`transcript` HIỆN TẠI (KI4 phase-04.md: GV
 * sửa mẫu sau đó không làm sai lịch sử).
 *
 * Thêm `examTitle` + `audioPath` KÝ LẠI (nghe lại tự do — trang xem lại, CLAUDE.md
 * §6 "bật `controls`, tua/nghe lại tự do") so với response `dictation-submit`.
 *
 * KHÔNG kiểm `is_disabled` — cùng quyết định đã chốt ở
 * `practice-history/detail-action.ts`: ẩn đề chỉ chặn luyện MỚI, không xoá quyền
 * xem lại lượt ĐÃ NỘP.
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { buildDictationReviewPayload } from '../_shared/dictation-review-payload.ts'
import { json, UUID_RE } from '../_shared/http.ts'
import { rejectIdentity } from '../_shared/practice-identity.ts'
import { signMediaPaths } from '../_shared/signed-urls.ts'

export async function handleDetail(
  admin: SupabaseClient,
  studentId: string,
  attemptId: unknown,
): Promise<Response> {
  // Cùng khuôn `practice-history/detail-action.ts`: sai dạng đi thẳng vào 403 gộp,
  // không phải 400 — phân biệt được là cho người dò biết họ đang dò đúng hướng.
  if (typeof attemptId !== 'string' || !UUID_RE.test(attemptId)) {
    return rejectIdentity()
  }

  const { data: row, error } = await admin
    .from('dictation_attempts')
    .select(
      'id, student_id, exam_id, group_id, marked_text, answers, blanks_total, correct_count, duration_seconds, submitted_at',
    )
    .eq('id', attemptId)
    .maybeSingle()

  if (error) {
    console.error(`dictation-history/detail: doc dictation_attempts loi ${error.code ?? '?'}`)
    return json({ error: 'server_error' }, 500)
  }
  // Lượt không tồn tại HOẶC thuộc em khác — gộp MỘT phản hồi (rejectIdentity),
  // không phân biệt (CLAUDE.md §2 NEVER #7).
  if (!row || row.student_id !== studentId) return rejectIdentity()

  const [examRes, groupRes] = await Promise.all([
    admin.from('exams').select('title').eq('id', row.exam_id).maybeSingle(),
    admin.from('question_groups').select('audio_url').eq('id', row.group_id).maybeSingle(),
  ])
  if (examRes.error || groupRes.error) {
    console.error('dictation-history/detail: doc exams/question_groups loi')
    return json({ error: 'server_error' }, 500)
  }

  const audioUrl = groupRes.data?.audio_url ?? null
  const signed = audioUrl !== null ? await signMediaPaths(admin, [audioUrl]) : new Map<string, string>()

  return json({
    ...buildDictationReviewPayload(row),
    examTitle: examRes.data?.title ?? '',
    audioPath: audioUrl !== null ? (signed.get(audioUrl) ?? null) : null,
  })
}
