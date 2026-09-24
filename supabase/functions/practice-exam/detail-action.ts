/**
 * `action=detail` — info một đề: tag, tiêu đề, part, số câu, có Listening hay
 * không. Cho phép trang đề TỰ TẢI được theo `examId` (bookmark), không cần đi
 * qua hub trước (phase 02 Key Insight 2).
 *
 * 404 `exam_unavailable` GỘP "không tồn tại" VÀ "is_disabled = true" thành MỘT lý
 * do — không cho người dò `examId` biết họ đang dò đúng hướng (cùng nguyên tắc
 * `rejectIdentity()`/`PRACTICE_CLOSED`).
 *
 * KHÔNG dùng cú pháp embed-resource của PostgREST (`exam_tags(tags(id,name))`) —
 * cùng lý lẽ đã ghi ở `practice-history/list-action.ts`: hình dạng object/mảng nó
 * trả về phụ thuộc quan hệ FK và dễ vỡ nếu sau này thêm FK thứ hai. Đọc riêng rồi
 * gộp trong JS thì luôn tường minh.
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { json, UUID_RE } from '../_shared/http.ts'

const examUnavailable = () =>
  json({ error: 'exam_unavailable', message: 'Không tìm thấy đề, hoặc đề không còn mở.' }, 404)

type ExamRow = { id: string; title: string }
type GroupRow = { part: number; audio_url: string | null }
type TagRow = { id: string; name: string }

export async function handleDetail(admin: SupabaseClient, examId: unknown): Promise<Response> {
  if (typeof examId !== 'string' || !UUID_RE.test(examId)) {
    return json({ error: 'bad_request', message: 'examId không hợp lệ.' }, 400)
  }

  const { data: examRow, error: examError } = await admin
    .from('exams')
    .select('id, title')
    .eq('id', examId)
    .eq('is_disabled', false)
    .maybeSingle()
  if (examError) {
    console.error(`practice-exam/detail: doc exams loi ${examError.code ?? '?'}`)
    return json({ error: 'server_error' }, 500)
  }
  if (!examRow) return examUnavailable()

  const [groupsRes, examTagsRes, countRes] = await Promise.all([
    admin.from('question_groups').select('part, audio_url').eq('exam_id', examId),
    admin.from('exam_tags').select('tag_id').eq('exam_id', examId),
    admin.from('questions').select('id', { count: 'exact', head: true }).eq('exam_id', examId),
  ])

  for (const [what, res] of [
    ['question_groups', groupsRes],
    ['exam_tags', examTagsRes],
    ['questions count', countRes],
  ] as const) {
    if (res.error) {
      console.error(`practice-exam/detail: doc ${what} loi ${res.error.code ?? '?'}`)
      return json({ error: 'server_error' }, 500)
    }
  }

  const groups = (groupsRes.data ?? []) as GroupRow[]
  const parts = [...new Set(groups.map((g) => g.part))].sort((a, b) => a - b)
  const hasListening = groups.some((g) => g.audio_url !== null)

  const tagIds = (examTagsRes.data ?? []).map((r) => (r as { tag_id: string }).tag_id)
  let tags: TagRow[] = []
  if (tagIds.length > 0) {
    const { data: tagRows, error: tagError } = await admin
      .from('tags')
      .select('id, name')
      .in('id', tagIds)
    if (tagError) {
      console.error(`practice-exam/detail: doc tags loi ${tagError.code ?? '?'}`)
      return json({ error: 'server_error' }, 500)
    }
    tags = ((tagRows ?? []) as TagRow[]).sort((a, b) => a.name.localeCompare(b.name))
  }

  const exam = examRow as ExamRow
  return json({
    exam: {
      id: exam.id,
      title: exam.title,
      tags,
      parts,
      hasListening,
      questionCount: countRes.count ?? 0,
    },
  })
}
