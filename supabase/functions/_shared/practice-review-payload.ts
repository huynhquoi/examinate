/**
 * `buildPracticeReviewPayload` — dựng payload xem lại của MỘT lượt luyện tập đã nộp.
 *
 * TRÍCH XUẤT có chủ đích từ `practice-submit` (phase 02, Key Insights) — không phải
 * refactor tiện tay. Logic join `questions`/`question_groups` để lấy
 * `correct_answer`/`explanation` rồi lọc theo scope là chỗ DUY NHẤT trong chế độ
 * luyện tập biết làm việc đó. `practice-history?action=detail` giờ cũng cần đúng
 * logic ấy để xem lại LỊCH SỬ (không chỉ lượt vừa nộp) — viết bản thứ hai là tạo
 * bản sao của CỔNG BẢO MẬT, và hai bản sẽ lệch nhau. Đây là MỘT hàm, dùng chung 2
 * caller (`practice-submit`, `practice-history`).
 *
 * AN TOÀN THEO CẤU TRÚC, KHÔNG THEO CALLER: hàm tự đọc hàng `practice_attempts`, tự
 * kiểm chủ sở hữu (`student_id === studentId`) và `submitted_at IS NOT NULL` — caller
 * KHÔNG được tự kiểm hai điều đó trước khi gọi. Một caller thứ ba sau này (endpoint
 * debug, tool export...) gọi thẳng hàm này mà quên kiểm vẫn không lộ đáp án, vì kiểm
 * nằm TRONG hàm. Ném `PracticeReviewDenied` khi một trong ba lý do (not_found/
 * forbidden/not_submitted) đúng; caller bắt riêng lỗi này để trả 403 — CÙNG thông
 * điệp bất kể lý do (phân biệt được là cho người dò biết họ đang dò đúng hướng).
 *
 * `score` cũng dựng Ở ĐÂY, từ CHÍNH hàng vừa đọc (`mapAttemptRowToScore`) — không
 * nhận `score` dựng sẵn từ caller. `grade_practice_attempt` (RPC) đã ghi đè
 * `raw_correct`/.../`total_score` vào hàng TRƯỚC KHI cả hai caller gọi hàm này, nên
 * đọc lại đúng hàng đó là MỘT nguồn số duy nhất — không còn "hai nguồn số, một hình
 * dạng payload" (một từ RPC camelCase, một hand-roll snake_case).
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import {
  fetchExamForReview,
  type ExamForClient,
  type ReviewGroup,
  type ReviewQuestion,
} from './exam-payload.ts'
import { filterToParts, LISTENING_PARTS, READING_PARTS } from './exam-sections.ts'
import { signMediaPaths } from './signed-urls.ts'

const ALL_PARTS = [...LISTENING_PARTS, ...READING_PARTS]

/**
 * Ba lý do từ chối, GỘP LÀM MỘT 403 ở caller (xem comment đầu file) — `reason` chỉ
 * để log nội bộ (KHÔNG bao giờ đưa vào response), không phải để phân biệt message.
 */
export class PracticeReviewDenied extends Error {
  constructor(public readonly reason: 'not_found' | 'forbidden' | 'not_submitted') {
    super(`practice_review_denied:${reason}`)
    this.name = 'PracticeReviewDenied'
  }
}

type AttemptRow = {
  id: string
  student_id: string
  exam_id: string
  scope: 'full' | 'part'
  parts: number[] | null
  submitted_at: string | null
  raw_correct: number | null
  raw_total: number | null
  scaled_listening: number | null
  scaled_reading: number | null
  total_score: number | null
  duration_seconds: number | null
  started_at: string
}

export type PracticeReviewScore = {
  rawCorrect: number | null
  rawTotal: number | null
  scaledListening: number | null
  scaledReading: number | null
  total: number | null
}

/** MỘT hàm, MỘT nguồn số cho `score` — xem comment đầu file. */
function mapAttemptRowToScore(row: AttemptRow): PracticeReviewScore {
  return {
    rawCorrect: row.raw_correct ?? null,
    rawTotal: row.raw_total ?? null,
    scaledListening: row.scaled_listening ?? null,
    scaledReading: row.scaled_reading ?? null,
    total: row.total_score ?? null,
  }
}

export type PracticeReviewPayload = {
  scope: 'full' | 'part'
  parts: number[] | null
  score: PracticeReviewScore
  submittedAt: string | null
  /** Thời gian HS báo lúc nộp, server đã kẹp (phase 03) — `null` cho lượt cũ trước
   *  migration `20260926090000` mà không có `submitted_at` để backfill. */
  durationSeconds: number | null
  startedAt: string
  groups: Array<
    Omit<ReviewGroup, 'image_url' | 'audio_url'> & {
      image_path: string | null
      audio_path: string | null
    }
  >
  questions: Array<ReviewQuestion & { selected: string | null; isCorrect: boolean | null }>
}

/**
 * Dựng payload xem lại của một lượt luyện tập — dùng chung `practice-submit` (ngay
 * sau khi chấm) và `practice-history?action=detail` (xem lại về sau, bất kể lúc
 * nào).
 *
 * Toàn bộ thân hàm nằm trong MỘT try/catch: lỗi ở bước đọc hàng/kiểm quyền ném
 * `PracticeReviewDenied`; lỗi bất ngờ ở bước join đề/ký media (đề bị xoá, object
 * storage lỗi tạm thời) được RETHROW NGUYÊN VẸN — không nuốt lỗi — để mỗi caller tự
 * quyết định mã trạng thái (`PracticeReviewDenied` → 403, lỗi khác → 500). Không
 * được để bất kỳ throw nào lọt ra ngoài `Deno.serve` chưa bắt của caller.
 */
export async function buildPracticeReviewPayload(
  admin: SupabaseClient,
  studentId: string,
  attemptId: string,
): Promise<PracticeReviewPayload> {
  try {
    const { data, error } = await admin
      .from('practice_attempts')
      .select(
        'id, student_id, exam_id, scope, parts, submitted_at, raw_correct, raw_total, ' +
          'scaled_listening, scaled_reading, total_score, duration_seconds, started_at',
      )
      .eq('id', attemptId)
      .maybeSingle()

    if (error) {
      throw new Error(`buildPracticeReviewPayload: doc practice_attempts loi ${error.code ?? '?'}`)
    }
    const row = data as AttemptRow | null
    if (!row) throw new PracticeReviewDenied('not_found')
    if (row.student_id !== studentId) throw new PracticeReviewDenied('forbidden')
    if (row.submitted_at === null) throw new PracticeReviewDenied('not_submitted')

    const score = mapAttemptRowToScore(row)
    const scope = row.scope
    const parts = row.parts
    const allowedParts = scope === 'full' ? ALL_PARTS : (parts as number[])

    const review = await fetchExamForReview(admin, row.exam_id)

    // `filterToParts` đòi hình dạng `ExamForClient` (có field `exam`) nhưng chỉ đọc
    // `.groups`/`.questions` — `ExamForReview` thiếu đúng field không dùng đó. Ép
    // kiểu qua `unknown` để KHÔNG viết một hàm lọc thứ hai (đúng ý phase-02.md); an
    // toàn vì `filterToParts` không bao giờ đọc `.exam` (xem thân hàm ở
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
      .eq('attempt_id', attemptId)
    if (savedError) {
      throw new Error(`buildPracticeReviewPayload: doc practice_answers loi ${savedError.code ?? '?'}`)
    }
    const answerByQuestion = new Map((savedAnswers ?? []).map((a) => [a.question_id, a]))

    // KHÔNG gọi `assertNoSecretsInPayload` Ở ĐÂY — nhánh này CỐ Ý chứa
    // `correct_answer`/`explanation`/`transcript` (§8, sau khi `submitted_at` đã
    // đóng dấu). Đây là sự bất đối xứng của `result-payload.ts` lặp lại y nguyên —
    // đừng "sửa" nó thành gọi, function sẽ ném và chết.
    return {
      scope,
      parts,
      score,
      submittedAt: row.submitted_at,
      durationSeconds: row.duration_seconds,
      startedAt: row.started_at,
      groups: filtered.groups.map(({ image_url, audio_url, ...rest }) => ({
        ...rest,
        image_path: image_url !== null ? (signed.get(image_url) ?? null) : null,
        audio_path: audio_url !== null ? (signed.get(audio_url) ?? null) : null,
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
  } catch (err) {
    // Rethrow NGUYÊN VẸN — không nuốt lỗi. `PracticeReviewDenied` hay lỗi bất ngờ
    // đều đi tiếp lên caller nguyên xi; caller là nơi quyết định 403 hay 500.
    throw err
  }
}
