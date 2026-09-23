/**
 * Fixture cho bảng quy đổi điểm + audio Listening giả — dùng chung cho các suite
 * đụng `score_conversion` (`verify:score-conversion-page`) và các suite cần đề
 * CÓ Listening (`verify:dictation-fn`, `verify:practice-fn`).
 *
 * Tách khỏi `exam-fixtures.ts` để cả hai file dưới 200 dòng. Phase 01 đã gỡ chế
 * độ thi thử — mọi helper liên quan `exam_attempts`/`attempt_deadlines`/
 * `grade_attempt` (đọc điểm, đặt mốc giờ, chấm tay) đã bị xoá khỏi file này.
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
 * Gắn audio cho đề → biến nó thành đề CÓ Listening.
 *
 * Audio là MỘT FILE MỖI GROUP (§6, migration `20260731160000`), nên hàm này tạo một
 * group Listening rồi gắn audio lên chính nó.
 *
 * Chỉ ghi `audio_url`/`audio_duration_seconds` trên DB — nó KHÔNG upload file thật
 * lên bucket. Nên test không cần file mp3 thật; dựng file thật chỉ làm suite chậm
 * mà không kiểm thêm gì (nhánh signed URL đã có suite riêng lo).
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
