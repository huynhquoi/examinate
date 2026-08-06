/**
 * Dựng một đề ĐẦY ĐỦ 200 câu qua CẢ 7 part, ghi thẳng bằng RPC `import_exam`.
 *
 * `buildExam` (`exam-fixtures.ts`) chỉ dựng Part 5 (tối đa 30 câu) + 1 câu Part 2 —
 * đủ cho hầu hết suite nhưng KHÔNG đủ cho hai việc phase 06 cần: `scope=full` phải
 * trả đúng 200 câu, và vòng lặp qua TỪNG part (`verify-practice-scope.ts`) cần đề
 * có mặt ở cả 7 part. Tách file riêng vì đây là fixture NẶNG mà phần lớn suite khác
 * (chỉ cần 2-3 câu Part 5) không cần tới.
 *
 * Cấu trúc group/part đi theo ĐÚNG `PART_SPEC` (CLAUDE.md §3) — không gõ tay số
 * 6/25/39/30/30/16/54.
 *
 * Audio/ảnh là ĐƯỜNG DẪN GIẢ, không phải file thật trong Storage: `signMediaPaths`
 * (`_shared/signed-urls.ts`) bỏ qua path không tồn tại thay vì ném lỗi (HANDOFF §4.81),
 * nên phép đếm câu / lọc part không cần ffmpeg dựng media thật.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { PART_NUMBERS, PART_SPEC, TOTAL_QUESTIONS } from '../../src/lib/toeic-constants.ts'

export type FullExam = {
  examId: string
  /** `question_no` → `question_id`. */
  byNo: Map<number, string>
  /** `question_no` → đáp án đúng — để test raw kỳ vọng khi trả lời đúng hết. */
  answerByNo: Map<number, string>
}

/**
 * Part 7 số group thay đổi. Cùng phân bố với
 * `scripts/lib/exam-import/build-valid-exam-fixture.ts` (tổng 54 câu) — để không
 * có hai nguồn sự thật khác nhau cho cùng một phân bố.
 */
export const PART7_GROUP_SIZES = [2, 3, 4, 2, 3, 4, 5, 5, 4, 3, 2, 4, 5, 4, 4]

export async function buildFullExam(
  admin: SupabaseClient,
  teacherId: string,
  title: string,
): Promise<FullExam> {
  const answerByNo = new Map<number, string>()
  const groups: Record<string, unknown>[] = []
  const questions: Record<string, unknown>[] = []

  let keyCounter = 0
  const nextKey = () => `G${String(++keyCounter).padStart(3, '0')}`

  for (const part of PART_NUMBERS) {
    const spec = PART_SPEC[part]
    // Chỉ Part 7 có `groups`/`perGroup` null — mọi part khác luôn có số nguyên.
    const sizes =
      part === 7 ? PART7_GROUP_SIZES : Array(spec.groups as number).fill(spec.perGroup as number)

    let questionNo = spec.from
    let orderIndex = 0

    for (const size of sizes) {
      const key = nextKey()
      groups.push({
        group_key: key,
        part,
        order_index: orderIndex,
        image_url: spec.needsImage ? `_fixtures/full-exam/p${part}-g${orderIndex}.png` : null,
        passages: [],
        transcript: spec.needsAudio ? `Transcript ${key}` : null,
        audio_url: spec.needsAudio ? `_fixtures/full-exam/p${part}-g${orderIndex}.mp3` : null,
        audio_duration_seconds: spec.needsAudio ? 8 : null,
      })
      orderIndex++

      for (let i = 0; i < size; i++) {
        // Luôn A/B/C — hợp lệ ở MỌI part, kể cả Part 2 (chỉ A/B/C, opt_d NULL).
        const answer = ['A', 'B', 'C'][questionNo % 3]
        answerByNo.set(questionNo, answer)
        const hasText = part >= 3 // Part 1/2: nội dung nằm trong audio (§3).
        questions.push({
          group_key: key,
          question_no: questionNo,
          part,
          question_text: hasText ? `Câu ${questionNo}?` : null,
          option_a: hasText ? 'a' : null,
          option_b: hasText ? 'b' : null,
          option_c: hasText ? 'c' : null,
          option_d: hasText && spec.options === 4 ? 'd' : null,
          correct_answer: answer,
          explanation: `Giải thích câu ${questionNo}.`,
        })
        questionNo++
      }
    }
  }

  if (questions.length !== TOTAL_QUESTIONS) {
    // Bảo vệ chính fixture: một lỗi trong vòng lặp trên phải nổ NGAY ở đây, không
    // được lặng lẽ dựng một đề thiếu câu rồi làm mọi suite dùng nó nghi ngờ sai chỗ.
    throw new Error(`buildFullExam dựng ${questions.length} câu, kỳ vọng ${TOTAL_QUESTIONS}`)
  }

  const examId = crypto.randomUUID()
  const { error } = await admin.rpc('import_exam', {
    payload: {
      exam_id: examId,
      created_by: teacherId,
      title,
      duration_listening: 2700,
      duration_reading: 4500,
      groups,
      questions,
    },
  })
  if (error) throw new Error(`import_exam (full) thất bại: ${error.message}`)

  const { data: qs } = await admin
    .from('questions')
    .select('id, question_no')
    .eq('exam_id', examId)
    .order('question_no')

  return {
    examId,
    byNo: new Map((qs ?? []).map((q) => [q.question_no, q.id])),
    answerByNo,
  }
}
