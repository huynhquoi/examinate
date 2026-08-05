/**
 * `action=read` — trả TOÀN BỘ đề cho trang sửa, kèm đáp án và giải thích.
 *
 * ════════════════════════════════════════════════════════════════════════════
 * ĐÂY LÀ LỐI RA THỨ HAI CỦA `correct_answer` TRONG CẢ HỆ THỐNG
 * ════════════════════════════════════════════════════════════════════════════
 *
 * Lối thứ nhất là `get-result`, gác bằng token + `review_unlocked_at`. Lối này gác
 * bằng MỘT điều kiện duy nhất: **đề phải thuộc về GV đang gọi**.
 *
 *   `verify_jwt = true` chỉ nói "có người đăng nhập", KHÔNG nói người đó là ai.
 *   Thiếu `ownsExam` ở đây = mọi tài khoản GV đọc được đáp án của mọi đề.
 *
 * Phép kiểm đó nằm ở `index.ts`, TRƯỚC khi vào file này. Đừng dời nó xuống đây và
 * cũng đừng bỏ nó ở đó.
 *
 * ─── CỐ Ý KHÔNG GỌI `assertNoSecretsInPayload` ─────────────────────────────
 *
 * Payload này PHẢI chứa `correct_answer`, `explanation`, `transcript` — đó là thứ
 * GV vào đây để sửa. Cùng sự bất đối xứng đã có ở `result-payload.ts`: nhánh KHOÁ
 * thì assert, nhánh MỞ thì không. Thêm assert vào đây là làm sập trang, không phải
 * làm nó an toàn hơn.
 *
 * ─── DÙNG LẠI `fetchExamForReview`, KHÔNG VIẾT DANH SÁCH CỘT MỚI ───────────
 *
 * `_shared/exam-payload.ts` cố ý là file DUY NHẤT trong dự án nơi `correct_answer`
 * xuất hiện trên đường đi ra client — để mọi diff chạm tới bí mật hiện ở một chỗ
 * người ta biết mà soi. Viết `select('... correct_answer ...')` ở đây là phá đúng
 * bất biến đó. Trang xem lại và trang sửa cần y hệt nhau, nên dùng chung một hàm.
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { fetchExamForReview } from '../_shared/exam-payload.ts'
import { signMediaPaths } from '../_shared/signed-urls.ts'
import { json } from '../_shared/http.ts'

export async function handleRead(admin: SupabaseClient, examId: string): Promise<Response> {
  const [examRes, review, counts] = await Promise.all([
    admin
      .from('exams')
      .select('id, title, is_published, duration_listening, duration_reading')
      .eq('id', examId)
      .single(),
    fetchExamForReview(admin, examId),
    countAttempts(admin, examId),
  ])

  if (examRes.error || !examRes.data) {
    return json({ error: 'server_error', message: 'Không đọc được đề.' }, 500)
  }

  // MỘT lời gọi cho mọi media của đề — audio lẫn ảnh. Sinh lại mỗi render là cache
  // bust (xem `signed-urls.ts`); ở trang GV thì hậu quả nhẹ hơn lúc thi, nhưng vẫn
  // là tải lại 21 MB không lý do.
  const paths = [
    ...review.groups.map((g) => g.audio_url),
    ...review.groups.map((g) => g.image_url),
  ].filter((p): p is string => typeof p === 'string' && p !== '')

  const signed = await signMediaPaths(admin, paths)

  const byGroup = new Map(review.groups.map((g) => [g.id, g]))
  const questionsOf = new Map<string, typeof review.questions>()
  for (const q of review.questions) {
    if (!byGroup.has(q.group_id)) continue // câu mồ côi — không thể, nhưng không đoán
    const list = questionsOf.get(q.group_id) ?? []
    list.push(q)
    questionsOf.set(q.group_id, list)
  }

  return json({
    exam: examRes.data,
    // Thứ tự `(part, order_index)` — cùng thứ tự với timeline nghe, nên lưới câu bên
    // trái trang sửa đọc được theo đúng trình tự học sinh gặp.
    groups: review.groups.map((g) => ({
      ...g,
      audio_view_url: g.audio_url ? (signed.get(g.audio_url) ?? null) : null,
      image_view_url: g.image_url ? (signed.get(g.image_url) ?? null) : null,
      questions: questionsOf.get(g.id) ?? [],
    })),
    attempts: counts,
  })
}

/**
 * Đếm attempt theo trạng thái — để trang sửa biết có nên cảnh báo không.
 *
 * `review_unlocked` là con số quan trọng nhất: nếu > 0 thì học sinh ĐÃ xem đáp án
 * cũ. Sửa đáp án xong, thứ các em đã chép về là sai — code không cứu được, chỉ
 * báo được.
 *
 * `{ count: 'exact', head: true }` → số đếm ở `count`, `data` luôn `null` (HANDOFF §2).
 */
async function countAttempts(admin: SupabaseClient, examId: string) {
  const base = () => admin.from('exam_attempts').select('id', { count: 'exact', head: true }).eq('exam_id', examId)

  const [total, submitted, inProgress, unlocked] = await Promise.all([
    base(),
    base().eq('status', 'submitted'),
    base().eq('status', 'in_progress'),
    base().not('review_unlocked_at', 'is', null),
  ])

  return {
    total: total.count ?? 0,
    submitted: submitted.count ?? 0,
    in_progress: inProgress.count ?? 0,
    review_unlocked: unlocked.count ?? 0,
  }
}
