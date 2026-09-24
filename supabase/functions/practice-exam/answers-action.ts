/**
 * `action=answers` — đáp án + giải thích + transcript của MỘT đề, tab "Đáp
 * án/transcript" ở trang đề (tải LƯỜI — chỉ gọi khi học sinh mở tab).
 *
 * KHÁC `practice-history?action=detail`: đó là xem lại MỘT LƯỢT LUYỆN TẬP đã
 * nộp, lọc theo `scope`/`parts` của lượt đó (`buildPracticeReviewPayload`). Ở
 * đây là bảng câu hỏi/đáp án CHUNG của cả đề, KHÔNG lọc theo scope nào — học sinh
 * xem toàn bộ đáp án của đề để tự đối chiếu, không gắn với lượt luyện nào.
 *
 * Gate DUY NHẤT: `is_disabled = false` (đề còn mở). KHÔNG có `review_unlocked_at`
 * hay `submitted_at` nào ở đây — không có lượt thi thử nào để mà khoá (chế độ
 * thi thử đã gỡ, CLAUDE.md §2/§8, A3). `identityToken` hợp lệ (đã kiểm ở
 * `index.ts`) chỉ để chặn người không có token thật, không dùng để lọc nội dung.
 *
 * KHÔNG gọi `assertNoSecretsInPayload` — xem khối comment đầu `index.ts`.
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { fetchExamForReview } from '../_shared/exam-payload.ts'
import { json, UUID_RE } from '../_shared/http.ts'
import { signMediaPaths } from '../_shared/signed-urls.ts'

const examUnavailable = () =>
  json({ error: 'exam_unavailable', message: 'Không tìm thấy đề, hoặc đề không còn mở.' }, 404)

export async function handleAnswers(admin: SupabaseClient, examId: unknown): Promise<Response> {
  if (typeof examId !== 'string' || !UUID_RE.test(examId)) {
    return json({ error: 'bad_request', message: 'examId không hợp lệ.' }, 400)
  }

  const { data: examRow, error: examError } = await admin
    .from('exams')
    .select('id')
    .eq('id', examId)
    .eq('is_disabled', false)
    .maybeSingle()
  if (examError) {
    console.error(`practice-exam/answers: doc exams loi ${examError.code ?? '?'}`)
    return json({ error: 'server_error' }, 500)
  }
  if (!examRow) return examUnavailable()

  try {
    const review = await fetchExamForReview(admin, examId)

    const mediaPaths = review.groups
      .flatMap((g) => [g.image_url, g.audio_url])
      .filter((u): u is string => u !== null)
    const signed = await signMediaPaths(admin, mediaPaths)

    return json({
      groups: review.groups.map(({ image_url, audio_url, ...rest }) => ({
        ...rest,
        image_path: image_url !== null ? (signed.get(image_url) ?? null) : null,
        audio_path: audio_url !== null ? (signed.get(audio_url) ?? null) : null,
      })),
      questions: review.questions,
    })
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err))
    return json({ error: 'server_error' }, 500)
  }
}
