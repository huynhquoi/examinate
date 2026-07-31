/**
 * Dựng một đề 200 câu HỢP LỆ để làm baseline cho test validator.
 *
 * Pattern: baseline hợp lệ + mỗi test tiêm đúng MỘT lỗi. Nếu baseline không sạch
 * thì mọi test đều nhiễu, nên `verify:exam-validator` kiểm baseline trước tiên.
 *
 * Chỉ dùng cho test — không import từ code chạy thật.
 */
import { PART_NUMBERS, PART_SPEC } from '../../../src/lib/toeic-constants.ts'
import type { GroupRow, ParsedWorkbook, QuestionRow } from './exam-import-types.ts'

/** Part 7 số group thay đổi. Phân bố này tổng đúng 54 câu, giống đề thật. */
const PART7_GROUP_SIZES = [2, 3, 4, 2, 3, 4, 5, 5, 4, 3, 2, 4, 5, 4, 4] // = 54

export type Fixture = ParsedWorkbook & {
  /** Tên file media được tham chiếu — test phải tạo sẵn trên đĩa. */
  mediaFiles: string[]
}

export function buildValidExamFixture(): Fixture {
  const groups: GroupRow[] = []
  const questions: QuestionRow[] = []
  const mediaFiles = new Set<string>()

  let groupsRow = 2 // dòng 1 là header
  let questionsRow = 2
  let keyCounter = 0

  const nextKey = () => `G${String(++keyCounter).padStart(3, '0')}`

  for (const part of PART_NUMBERS) {
    const spec = PART_SPEC[part]
    const sizes =
      part === 7 ? PART7_GROUP_SIZES : Array(spec.groups as number).fill(spec.perGroup as number)

    let questionNo = spec.from
    let orderIndex = 0

    for (const size of sizes) {
      const key = nextKey()
      // MỘT FILE MỖI GROUP (§6, migration 20260731160000). Tên mang cả part và số câu
      // đầu để người đọc log biết ngay file nào của đoạn nào.
      const audioFile = spec.needsAudio ? `p${part}-q${questionNo}.mp3` : null
      const imageFile = spec.needsImage ? `q${questionNo}.png` : null
      if (audioFile) mediaFiles.add(audioFile)
      if (imageFile) mediaFiles.add(imageFile)

      // Part 6 luôn có passage; Part 7 dùng passage (nhánh ảnh đã có test riêng).
      const passageCells: (string | null)[] =
        part === 6 || part === 7 ? [`Passage của ${key}`, null, null] : [null, null, null]

      groups.push({
        excelRow: groupsRow++,
        groupKey: key,
        part,
        order: orderIndex++,
        audioFile,
        imageFile,
        passageCells,
        transcript: spec.needsAudio ? `Transcript của ${key}` : null,
      })

      for (let i = 0; i < size; i++) {
        const answer = ['A', 'B', 'C'][questionNo % 3] // luôn hợp lệ, kể cả Part 2
        // Part 1 và 2 hầu như không có text trên giấy (CLAUDE.md §3).
        const hasText = part >= 3
        questions.push({
          excelRow: questionsRow++,
          groupKey: key,
          questionNo,
          questionText: hasText ? `Câu ${questionNo}?` : null,
          optA: hasText ? 'A' : null,
          optB: hasText ? 'B' : null,
          optC: hasText ? 'C' : null,
          optD: hasText && spec.options === 4 ? 'D' : null,
          answer,
          answerCheck: answer,
          explanation: `Giải thích câu ${questionNo}`,
          })
        questionNo++
      }
    }
  }

  return { groups, questions, mediaFiles: [...mediaFiles] }
}
