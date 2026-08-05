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
import {
  INTRO_DIRECTIONS_PATH,
  INTRO_VOLUME_PATH,
  signMediaPaths,
} from './signed-urls.ts'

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
  // group đầu TRƯỚC khi đồng hồ chạy. Signed URL không phải nội dung đề — không có
  // câu hỏi, không có đáp án — nên gửi sớm không lộ gì.
  //
  // Sinh MỘT LẦN mỗi lời gọi, client giữ trong state: sinh lại mỗi render thì query
  // string đổi → browser coi là URL khác → tải lại giữa lúc đang thi (§6).
  //
  // Audio và ảnh sign CHUNG một lời gọi: từ khi audio là một-file-mỗi-group thì cả hai
  // chỉ là "đường dẫn trong bucket cần token", và ~61 path trong một round-trip thay
  // vì hai là thứ học sinh đang chờ.
  // Audio lấy từ groups CHƯA LỌC. Ở `not_started` thì `filterToParts` bỏ hết group
  // (chưa được xem câu nào), nhưng màn hình Bắt đầu vẫn phải preload được đoạn đầu —
  // đó là lý do timeline là một mảng riêng chứ không nằm trong `groups`.
  //
  // Nó vẫn KHÔNG phải hai nguồn sự thật: mảng này dẫn xuất từ `examData.groups` ngay
  // tại đây, mỗi lời gọi, nên không có bản nào để trôi khỏi bản kia.
  const listeningGroups = examData.groups
    .filter((g) => g.audio_url !== null && g.audio_duration_seconds !== null)
    .sort((x, y) => x.part - y.part || x.order_index - y.order_index)

  const mediaPaths = [
    ...visible.groups.map((g) => g.image_url),
    ...listeningGroups.map((g) => g.audio_url),
    // Phần mở đầu: path CỐ ĐỊNH, dùng chung mọi đề, không có trong DB. Ký chung
    // một lời gọi với media của đề — thiếu file thì `signMediaPaths` bỏ qua và
    // client tự bỏ bước đó.
    INTRO_VOLUME_PATH,
    INTRO_DIRECTIONS_PATH,
  ].filter((u): u is string => u !== null)
  const signed = await signMediaPaths(supabase, mediaPaths)

  // `*_path` chứ không phải `*_url`: giá trị là đường dẫn TƯƠNG ĐỐI kèm token, client
  // phải ghép base URL của mình. Đổi tên để không ai lỡ gán thẳng vào `<img src>` /
  // `<audio src>`.
  const groups = visible.groups.map(({ image_url, audio_url: _audio, ...rest }) => ({
    ...rest,
    image_path: image_url !== null ? signed.get(image_url) ?? null : null,
  }))

  /**
   * Dòng Listening: các đoạn audio theo thứ tự phát.
   *
   * Chỉ có đường dẫn signed + độ dài + `groupId` — KHÔNG có câu hỏi, KHÔNG có đáp án.
   * Nên gửi nó ở `not_started` không lộ gì, và màn hình Bắt đầu preload được đoạn đầu
   * trước khi đồng hồ chạy (§6).
   *
   * `groupId` là thứ client dùng để hiện ĐÚNG nhóm câu đang được đọc.
   */
  const audioSegments = listeningGroups.map((g) => ({
    groupId: g.id,
    part: g.part,
    orderIndex: g.order_index,
    path: signed.get(g.audio_url as string) ?? '',
    durationSeconds: g.audio_duration_seconds as number,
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
    audioSegments,
    /**
     * Hai đoạn phát TRƯỚC khi đồng hồ chạy: chỉnh âm lượng, rồi directions.
     *
     * Nằm NGOÀI `audioSegments` có chủ đích — `audioSegments` là timeline mà
     * `listening-timeline.ts` cộng dồn để suy ra "đang ở đoạn nào, giây nào".
     * Nhét phần mở đầu vào đó là dịch toàn bộ mốc đi vài phút, và mọi phép tính
     * resume/clamp sẽ sai theo mà không có gì báo.
     *
     * `null` = chưa upload file đó → client bỏ qua bước đó.
     */
    intro: {
      volumePath: signed.get(INTRO_VOLUME_PATH) ?? null,
      directionsPath: signed.get(INTRO_DIRECTIONS_PATH) ?? null,
    },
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
