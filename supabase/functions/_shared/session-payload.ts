/**
 * Dựng payload phiên thi gửi về client. CỔNG DUY NHẤT — NEVER #1.
 *
 * Dùng chung bởi `start-attempt` (mở link / reload / chuyển section) và
 * `start-listening` (bấm nút Bắt đầu). Hai function, một payload — viết hai lần thì
 * luật lọc theo phase sẽ trôi khỏi nhau, và cái trôi mất là hàng rào chống đọc
 * Reading sớm.
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import type { AttemptState } from './attempt-state.ts'
import { assertNoSecretsInPayload } from './assert-no-secrets.ts'
import { fetchExamForClient } from './exam-payload.ts'
import { filterToParts, partsForPhase } from './exam-sections.ts'
import { signAudioParts, signImageUrls } from './signed-urls.ts'

type AttemptRow = { id: string; exam_id: string; stall_credit_seconds: number }

/**
 * Đọc đề, lọc theo phase, sign media, gộp đáp án đã lưu.
 *
 * Ném nếu payload chứa khoá bí mật — thà 500 còn hơn lộ đáp án.
 */
export async function buildSessionPayload(
  supabase: SupabaseClient,
  attempt: AttemptRow,
  state: AttemptState,
): Promise<Record<string, unknown>> {
  const examData = await fetchExamForClient(supabase, attempt.exam_id)
  const visible = filterToParts(examData, partsForPhase(state.phase))

  // Audio luôn gửi kèm, kể cả ở `not_started`: màn hình Bắt đầu phải preload được
  // Part 1 TRƯỚC khi đồng hồ chạy. Signed URL không phải nội dung đề — không có
  // câu hỏi, không có đáp án — nên gửi sớm không lộ gì.
  //
  // Sinh MỘT LẦN mỗi lời gọi, client giữ trong state: sinh lại mỗi render thì query
  // string đổi → browser coi là URL khác → tải lại 5 MB giữa lúc đang thi (§6).
  const [signedAudio, signedImages] = await Promise.all([
    signAudioParts(supabase, examData.audioParts),
    signImageUrls(
      supabase,
      visible.groups.map((g) => g.image_url).filter((u): u is string => u !== null),
    ),
  ])

  // `image_path` chứ không phải `image_url`: giá trị là đường dẫn TƯƠNG ĐỐI kèm
  // token, client phải ghép base URL của mình. Đổi tên để không ai lỡ gán thẳng
  // vào `<img src>`.
  const groups = visible.groups.map(({ image_url, ...rest }) => ({
    ...rest,
    image_path: image_url !== null ? signedImages.get(image_url) ?? null : null,
  }))

  // Đáp án đã sync trước đó, để resume trên máy khác.
  const { data: saved } = await supabase
    .from('attempt_answers')
    .select('question_id, selected')
    .eq('attempt_id', attempt.id)

  const payload = {
    phase: state.phase,
    attemptId: attempt.id,
    exam: examData.exam,
    groups,
    questions: visible.questions,
    audioParts: signedAudio,
    timing: {
      serverNow: new Date().toISOString(),
      listeningDeadline: state.listeningDeadline,
      readingDeadline: state.readingDeadline,
      secondsRemaining: state.secondsRemaining,
      listeningOffsetSeconds: state.listeningOffsetSeconds,
      /**
       * Credit ĐÃ được tính vào `listeningOffsetSeconds` ở trên.
       *
       * Client cần con số này để tự chỉnh offset khi credit tăng giữa phiên: bù thêm
       * N giây nghĩa là vị trí audio đúng LÙI LẠI N giây so với wall-clock. Không có
       * nó thì client phải fetch lại cả payload chỉ để biết một số nguyên.
       *
       * Không phải bí mật — chỉ là thời gian mạng của chính học sinh.
       */
      stallCreditSeconds: attempt.stall_credit_seconds,
    },
    savedAnswers: Object.fromEntries((saved ?? []).map((a) => [a.question_id, a.selected])),
  }

  // Lưới an toàn cuối. Ném ra ngoài để caller trả 500 — thà lỗi còn hơn lộ đáp án.
  assertNoSecretsInPayload(payload)
  return payload
}
