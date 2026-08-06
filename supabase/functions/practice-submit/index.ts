/**
 * `practice-submit` — chấm một lượt luyện tập, TRẢ đáp án/giải thích/transcript
 * của ĐÚNG phạm vi đã luyện.
 *
 * ════════════════════════════════════════════════════════════════════════════
 * LỐI RA THỨ BA CỦA `correct_answer` (sau `get-result` và `edit-exam?action=read`)
 * ════════════════════════════════════════════════════════════════════════════
 *
 * Bốn điều kiện, thiếu một là hỏng:
 *
 *   1. identityToken hợp lệ                → bằng không: 403 chung chung
 *   2. lượt luyện thuộc CHÍNH em ấy         → bằng không: 403, CÙNG câu với token sai
 *   3. `submitted_at` đóng dấu TRONG lời gọi này → mới đọc `fetchExamForReview`
 *   4. lọc theo `scope` (`filterToParts`)   → KHÔNG trả đáp án ngoài phạm vi đã luyện
 *
 * Ba lý do từ chối ở bước 1–2 (token rác / lượt của em khác / lượt không tồn tại)
 * gộp làm MỘT — cùng 403, cùng message. Phân biệt được là cho người dò biết họ
 * đang dò đúng hướng.
 *
 * KHÔNG yêu cầu JWT: học sinh không có tài khoản.
 */
import { createClient } from 'npm:@supabase/supabase-js@2'
import {
  fetchExamForReview,
  type ExamForClient,
  type ReviewGroup,
  type ReviewQuestion,
} from '../_shared/exam-payload.ts'
import { filterToParts, LISTENING_PARTS, READING_PARTS } from '../_shared/exam-sections.ts'
import { handlePreflight, json, UUID_RE } from '../_shared/http.ts'
import { practiceErrorResponse } from '../_shared/practice-errors.ts'
import { rejectIdentity, resolveIdentity } from '../_shared/practice-identity.ts'
import { signMediaPaths } from '../_shared/signed-urls.ts'

const ALL_PARTS = [...LISTENING_PARTS, ...READING_PARTS]

/**
 * `grade_practice_attempt` KHÔNG tự validate dạng `p_answers` (phase 01 review M1):
 * `jsonb_each_text` lỗi thô nếu không phải object, `j.key::uuid` lỗi cast thô nếu
 * key không phải UUID. Lỗi thô đó KHÔNG theo khuôn `TOKEN: mo ta` nên sẽ rơi xuống
 * nhánh 500 chung nếu không được lọc trước ở đây.
 *
 * Hai lớp tách bạch, cả hai đều là validate DẠNG dữ liệu (được phép ở Edge
 * Function), không phải validate NGHIỆP VỤ (bị cấm):
 *
 *   1. `answers` KHÔNG phải object (mảng, chuỗi, số, null) → 400 ngay, không gọi RPC.
 *      Đây là lỗi hình dạng ở tầng TRÊN CÙNG, khác hẳn key/value lẻ tẻ sai bên trong.
 *   2. Trong một object hợp lệ, TỪNG key không khớp `UUID_RE` bị BỎ QUA (không làm
 *      hỏng cả request) — một câu hỏi lạc không được phép huỷ toàn bộ bài nộp.
 */
function sanitizeAnswers(input: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(input)) {
    if (!UUID_RE.test(key)) continue
    out[key] = typeof value === 'string' ? value : String(value)
  }
  return out
}

Deno.serve(async (req) => {
  const early = handlePreflight(req)
  if (early) return early

  let body: { identityToken?: unknown; practiceAttemptId?: unknown; answers?: unknown }
  try {
    body = (await req.json()) ?? {}
  } catch {
    return json({ error: 'bad_request', message: 'Body phải là JSON.' }, 400)
  }

  const { identityToken, practiceAttemptId, answers } = body

  // Lỗi hình dạng ở tầng TRÊN CÙNG của `answers` — chặn TRƯỚC khi tới RPC. Xem
  // comment đầy đủ ở `sanitizeAnswers`.
  if (typeof answers !== 'object' || answers === null || Array.isArray(answers)) {
    return json({ error: 'bad_request', message: 'answers phải là object { questionId: "A" }.' }, 400)
  }

  const admin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false } },
  )

  // ── Điều kiện 1 ─────────────────────────────────────────────────────────────
  const identity = await resolveIdentity(admin, identityToken)
  if (!identity.ok) return rejectIdentity()

  if (typeof practiceAttemptId !== 'string' || !UUID_RE.test(practiceAttemptId)) {
    return rejectIdentity()
  }

  // ── Điều kiện 2: tồn tại + thuộc CHÍNH em này, gộp làm một ───────────────────
  const { data: attemptRow, error: attemptError } = await admin
    .from('practice_attempts')
    .select('exam_id, student_id, scope, parts')
    .eq('id', practiceAttemptId)
    .maybeSingle()

  if (attemptError) {
    console.error(`practice-submit: doc practice_attempts loi ${attemptError.code ?? '?'}`)
    return json({ error: 'server_error' }, 500)
  }
  if (!attemptRow || attemptRow.student_id !== identity.studentId) return rejectIdentity()

  // Chấm — đóng dấu `submitted_at` TRONG lời gọi này, hoặc trả lại số cũ nếu đã nộp.
  // Cast an toàn: guard phía trên đã xác nhận runtime là object, không null/mảng —
  // TS chỉ thu hẹp `unknown` về `object`, thiếu index signature `sanitizeAnswers` cần.
  const cleanAnswers = sanitizeAnswers(answers as Record<string, unknown>)
  const { data: scoreData, error: rpcError } = await admin.rpc('grade_practice_attempt', {
    p_attempt_id: practiceAttemptId,
    p_answers: cleanAnswers,
  })

  if (rpcError) {
    const known = practiceErrorResponse(rpcError.message)
    if (known) return known
    console.error(`grade_practice_attempt loi: ${rpcError.code ?? '?'} ${rpcError.message ?? '?'}`)
    return json({ error: 'server_error' }, 500)
  }

  const score = (scoreData ?? {}) as {
    rawCorrect?: number | null
    rawTotal?: number | null
    scaledListening?: number | null
    scaledReading?: number | null
    totalScore?: number | null
    submittedAt?: string | null
  }

  const scope = attemptRow.scope as 'full' | 'part'
  const parts = attemptRow.parts as number[] | null
  const allowedParts = scope === 'full' ? ALL_PARTS : (parts as number[])

  try {
    const review = await fetchExamForReview(admin, attemptRow.exam_id)

    // ── Điều kiện 4 ─────────────────────────────────────────────────────────
    // `filterToParts` đòi hình dạng `ExamForClient` (có field `exam`) nhưng chỉ
    // đọc `.groups`/`.questions` — `ExamForReview` thiếu đúng field không dùng đó.
    // Ép kiểu qua `unknown` để KHÔNG viết một hàm lọc thứ hai (đúng ý phase-02.md);
    // an toàn vì `filterToParts` không bao giờ đọc `.exam` (xem thân hàm ở
    // `exam-sections.ts`).
    const filtered = filterToParts(review as unknown as ExamForClient, allowedParts) as unknown as {
      groups: ReviewGroup[]
      questions: ReviewQuestion[]
    }

    const mediaPaths = filtered.groups
      .flatMap((g) => [g.image_url, g.audio_url])
      .filter((u): u is string => u !== null)
    const signed = await signMediaPaths(admin, mediaPaths)

    const { data: savedAnswers, error: savedError } = await admin
      .from('practice_answers')
      .select('question_id, selected, is_correct')
      .eq('attempt_id', practiceAttemptId)
    if (savedError) {
      console.error(`practice-submit: doc practice_answers loi ${savedError.code ?? '?'}`)
      return json({ error: 'server_error' }, 500)
    }
    const answerByQuestion = new Map((savedAnswers ?? []).map((a) => [a.question_id, a]))

    const payload = {
      scope,
      parts,
      score: {
        rawCorrect: score.rawCorrect ?? null,
        rawTotal: score.rawTotal ?? null,
        scaledListening: score.scaledListening ?? null,
        scaledReading: score.scaledReading ?? null,
        total: score.totalScore ?? null,
      },
      submittedAt: score.submittedAt ?? null,
      groups: filtered.groups.map(({ image_url, audio_url, ...rest }) => ({
        ...rest,
        image_path: image_url !== null ? signed.get(image_url) ?? null : null,
        audio_path: audio_url !== null ? signed.get(audio_url) ?? null : null,
      })),
      questions: filtered.questions.map((q) => {
        const a = answerByQuestion.get(q.id)
        return {
          ...q,
          selected: a?.selected ?? null,
          isCorrect: a?.is_correct ?? null,
        }
      }),
    }

    // KHÔNG gọi `assertNoSecretsInPayload` Ở ĐÂY — nhánh này CỐ Ý chứa
    // `correct_answer`/`explanation`/`transcript` (§8, sau khi `submitted_at` đã
    // đóng dấu ở bước chấm phía trên). Đây là sự bất đối xứng của `result-payload.ts`
    // lặp lại y nguyên — đừng "sửa" nó thành gọi, function sẽ ném và chết.
    return json(payload)
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err))
    return json({ error: 'server_error' }, 500)
  }
})
