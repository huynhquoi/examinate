/**
 * Fixture riêng cho việc test chấm điểm (phase 06).
 *
 * Tách khỏi `exam-fixtures.ts` để cả hai file dưới 200 dòng, và vì đây là mối
 * quan tâm khác: `exam-fixtures` dựng ĐỀ, file này dựng ĐIỀU KIỆN CHẤM.
 */
import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Bảng quy đổi giả, CỐ Ý PHI TUYẾN.
 *
 * ─── VÌ SAO PHẢI PHI TUYẾN ─────────────────────────────────────────────────
 *
 * NEVER #9 cấm tính điểm bằng `số_câu_đúng × 5`. Một bảng tuyến tính sẽ cho ra
 * ĐÚNG kết quả của công thức bị cấm, nên test dùng bảng tuyến tính KHÔNG phân
 * biệt được "tra bảng" với "nhân 5" — nó sẽ xanh cả khi code vi phạm.
 *
 * Đường cong lồi: scaled = 5 + round(490 × (raw/100)^1.3). Giữ hai đầu đúng như
 * TOEIC thật (raw 0 → 5, raw 100 → 495) nhưng lệch hẳn ở giữa (raw 50 → 204,
 * trong khi 50×5 = 250), nên phép thử phủ định có chỗ bấu víu.
 *
 * KHÔNG PHẢI SỐ THẬT. Bảng thật lấy từ sách nguồn — xem HANDOFF §5. Hàm này chỉ
 * tồn tại trong test và luôn được dọn sau đó.
 */
export const fakeScaled = (raw: number): number =>
  5 + Math.round(490 * Math.pow(raw / 100, 1.3))

export type ScoreConversionRow = { section: string; raw_correct: number; scaled: number }

/**
 * Chụp bảng quy đổi ĐANG CÓ. Gọi TRƯỚC `try`, kết quả đưa vào `cleanupScoreConversion`.
 *
 * ─── VÌ SAO KHÔNG CÒN "DỌN = XOÁ SẠCH" ─────────────────────────────────────
 *
 * Trước đây `cleanupScoreConversion` xoá trắng bảng, vì bất biến khi đó là "bảng
 * rỗng cho tới khi có số thật". Từ lúc GV nạp bảng thật vào, bất biến đó SAI: chạy
 * `verify:all` một lần là bảng thật biến mất, và triệu chứng chỉ hiện ra ở lần nộp
 * bài kế tiếp dưới dạng `P0002 score_conversion missing`. Đã xảy ra một lần.
 *
 * Nên dọn = TRẢ LẠI ĐÚNG THỨ ĐANG CÓ. Bảng rỗng thì trả về rỗng (y như cũ), có số
 * thật thì trả lại số thật. Test vẫn chạy trên bảng giả phi tuyến như trước.
 */
export async function snapshotScoreConversion(
  admin: SupabaseClient,
): Promise<ScoreConversionRow[]> {
  const { data, error } = await admin
    .from('score_conversion')
    .select('section, raw_correct, scaled')
  if (error) throw new Error(`đọc score_conversion thất bại: ${error.message}`)
  return data ?? []
}

/**
 * Nạp bảng quy đổi giả (101 dòng × 2 section), ĐÈ lên bảng đang có.
 *
 * Mọi caller BẮT BUỘC dọn trong `finally`, kể cả khi test ném lỗi.
 */
export async function seedScoreConversion(admin: SupabaseClient): Promise<void> {
  const rows: ScoreConversionRow[] = []
  for (const section of ['listening', 'reading']) {
    for (let raw = 0; raw <= 100; raw++) {
      rows.push({ section, raw_correct: raw, scaled: fakeScaled(raw) })
    }
  }
  const { error } = await admin
    .from('score_conversion')
    .upsert(rows, { onConflict: 'section,raw_correct' })
  if (error) throw new Error(`seed score_conversion thất bại: ${error.message}`)
}

/**
 * Trả bảng về đúng trạng thái lúc `snapshotScoreConversion` chụp.
 *
 * `snapshot` là tham số BẮT BUỘC — không có mặc định. Bỏ mặc định thì TypeScript
 * bắt mọi call site phải nghĩ về nó; để mặc định `[]` thì một call site quên truyền
 * sẽ lặng lẽ xoá mất bảng thật, đúng cái bug này.
 */
export async function cleanupScoreConversion(
  admin: SupabaseClient,
  snapshot: ScoreConversionRow[],
): Promise<void> {
  await admin.from('score_conversion').delete().gte('raw_correct', 0)
  if (snapshot.length === 0) return

  const { error } = await admin
    .from('score_conversion')
    .upsert(snapshot, { onConflict: 'section,raw_correct' })
  // Ném thật: tới đây bảng thật đã bị xoá, khôi phục hỏng nghĩa là MẤT DỮ LIỆU.
  // Im lặng ở đây thì lần nộp bài sau mới lộ, lúc đó không ai nối được nguyên nhân.
  if (error) {
    throw new Error(
      `KHÔI PHỤC score_conversion THẤT BẠI (${snapshot.length} dòng đã mất): ${error.message}\n` +
        'Nạp lại: npx tsx scripts/import-score-conversion.ts seed/score-conversion.csv',
    )
  }
}

/**
 * Ghi đáp án với `server_synced_at` ĐẶT TAY.
 *
 * `sync-answers` luôn đóng dấu `now()`, nên không có cách nào qua đường đó mà test
 * được clamp ở biên. Clamp là thứ quyết định câu nào được tính điểm — nó cần được
 * kiểm ở đúng ranh giới (deadline − 1s, + 29s, + 31s), không phải "khoảng khoảng".
 */
export async function putAnswerAt(
  admin: SupabaseClient,
  attemptId: string,
  questionId: string,
  selected: string,
  syncedAt: Date,
): Promise<void> {
  const { error } = await admin.from('attempt_answers').upsert(
    {
      attempt_id: attemptId,
      question_id: questionId,
      selected,
      server_synced_at: syncedAt.toISOString(),
    },
    { onConflict: 'attempt_id,question_id' },
  )
  if (error) throw new Error(`putAnswerAt thất bại: ${error.message}`)
}

/**
 * Gắn audio cho đề → biến nó thành đề CÓ Listening.
 *
 * Audio là MỘT FILE MỖI GROUP (§6, migration `20260731160000`), nên hàm này tạo một
 * group Listening rồi gắn audio lên chính nó.
 *
 * `grade_attempt` chỉ kiểm SỰ TỒN TẠI của group có `audio_url` để quyết định có tính
 * điểm Listening hay không; nó không đụng tới Storage. Nên test không cần file mp3
 * thật — dựng file thật chỉ làm suite chậm mà không kiểm thêm gì (nhánh signed URL đã
 * có `verify:listening-payload` lo).
 */
export async function addAudioPart(
  admin: SupabaseClient,
  examId: string,
  part = 1,
  durationSeconds = 600,
): Promise<void> {
  // `order_index` cao để không đụng group nào fixture khác đã tạo cho part này.
  const { error } = await admin.from('question_groups').insert({
    exam_id: examId,
    part,
    order_index: 900 + part,
    audio_url: `${examId}/p${part}-audio.mp3`,
    audio_duration_seconds: durationSeconds,
  })
  if (error) throw new Error(`addAudioPart thất bại: ${error.message}`)
}

export type AttemptScore = {
  status: string
  submitted_at: string | null
  raw_listening: number | null
  raw_reading: number | null
  scaled_listening: number | null
  scaled_reading: number | null
  total_score: number | null
}

/**
 * Đọc lại điểm + trạng thái sau khi chấm.
 *
 * Khai kiểu trả về tường minh: chuỗi `select` nối bằng `+` làm supabase-js không
 * suy ra được kiểu hàng, và nó rơi về union có `GenericStringError` khiến mọi
 * truy cập field đều đỏ.
 */
export async function readAttemptScore(
  admin: SupabaseClient,
  attemptId: string,
): Promise<AttemptScore | null> {
  const { data } = await admin
    .from('exam_attempts')
    .select(
      'status, submitted_at, raw_listening, raw_reading, ' +
        'scaled_listening, scaled_reading, total_score',
    )
    .eq('id', attemptId)
    .single()
  return (data as AttemptScore | null) ?? null
}

/** Gọi thẳng hàm chấm bằng service_role — mô phỏng đúng việc cron làm. */
export async function callGradeAttempt(admin: SupabaseClient, attemptId: string) {
  return admin.rpc('grade_attempt', { p_attempt_id: attemptId })
}

/**
 * Đặt lại mốc bắt đầu của attempt.
 *
 * `buildAttempt` chỉ dựng được nhánh "đã sang Reading". Muốn test nhánh "bỏ dở
 * giữa Listening" (`reading_started_at` NULL) thì phải sửa sau khi tạo — và đó là
 * nhánh không có nó thì attempt kẹt `in_progress` vĩnh viễn, nên nó cần test.
 */
export async function setAttemptTiming(
  admin: SupabaseClient,
  attemptId: string,
  timing: {
    listeningStartedAt?: Date | null
    readingStartedAt?: Date | null
    /** Cap 180s đã cưỡng chế ở DB — chỉ nới deadline Listening (§6). */
    stallCreditSeconds?: number
  },
): Promise<void> {
  const patch: Record<string, string | number | null> = {}
  if ('listeningStartedAt' in timing) {
    patch.listening_started_at = timing.listeningStartedAt?.toISOString() ?? null
  }
  if ('readingStartedAt' in timing) {
    patch.reading_started_at = timing.readingStartedAt?.toISOString() ?? null
  }
  if (timing.stallCreditSeconds !== undefined) {
    patch.stall_credit_seconds = timing.stallCreditSeconds
  }
  const { error } = await admin.from('exam_attempts').update(patch).eq('id', attemptId)
  if (error) throw new Error(`setAttemptTiming thất bại: ${error.message}`)
}

/** Đọc deadline mà phía SQL tính — để so với bản TS (`verify:deadline-parity`). */
export async function sqlDeadlines(admin: SupabaseClient, attemptId: string) {
  const { data, error } = await admin
    .rpc('attempt_deadlines', { p_attempt_id: attemptId })
    .single()
  if (error) throw new Error(`attempt_deadlines thất bại: ${error.message}`)
  return data as { listening_deadline: string | null; reading_deadline: string | null }
}
