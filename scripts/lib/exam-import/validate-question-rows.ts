/**
 * Luật validate ở mức TỪNG HÀNG — đáp án, options, media.
 *
 * Luật cấu trúc đề nằm ở validate-exam-structure.ts.
 */
import { existsSync } from 'node:fs'
import { extname, join } from 'node:path'
import { PART_SPEC, partForQuestionNo, validAnswersForPart } from '../../../src/lib/toeic-constants.ts'
import type { GroupRow, QuestionRow, ValidationIssue } from './exam-import-types.ts'
import { ALLOWED_MEDIA_EXTS } from './upload-media.ts'

/**
 * Đáp án: có mặt, hợp lệ với part, và KHỚP cột nhập lần 2.
 *
 * `answer_check` là biện pháp CHÍNH bắt lỗi sai đáp án — thứ mà không luật nào
 * khác bắt được. Một ô ghi B trong khi đúng là C thì mọi luật đếm/format đều
 * thấy hợp lệ, và đề hỏng một cách im lặng. Nhập hai lần độc lập rồi đối chiếu
 * là cách duy nhất phát hiện.
 */
export function checkAnswers(questions: QuestionRow[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  for (const q of questions) {
    const at = { sheet: 'Questions' as const, row: q.excelRow }

    if (q.answer === null) {
      issues.push({ ...at, message: 'answer rỗng' })
    }
    if (q.answerCheck === null) {
      issues.push({ ...at, message: 'answer_check rỗng — phải nhập đáp án lần 2 độc lập' })
    }
    if (q.answer !== null && q.answerCheck !== null && q.answer !== q.answerCheck) {
      issues.push({
        ...at,
        message:
          `ĐÁP ÁN LỆCH: answer = "${q.answer}" nhưng answer_check = "${q.answerCheck}". ` +
          'Mở lại sách đối chiếu — đây là loại lỗi không luật nào khác bắt được.',
      })
    }

    if (q.questionNo === null || q.answer === null) continue
    const part = partForQuestionNo(q.questionNo)
    if (part === null) continue

    const valid = validAnswersForPart(part)
    if (!valid.includes(q.answer)) {
      issues.push({
        ...at,
        message: `answer "${q.answer}" không hợp lệ với Part ${part} (chỉ nhận ${valid.join('/')})`,
      })
    }
  }
  return issues
}

/** Options: A/B/C bắt buộc; D bắt buộc ở part 4-options và PHẢI rỗng ở Part 2. */
export function checkOptions(questions: QuestionRow[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  for (const q of questions) {
    if (q.questionNo === null) continue
    const part = partForQuestionNo(q.questionNo)
    if (part === null) continue
    const at = { sheet: 'Questions' as const, row: q.excelRow }
    const spec = PART_SPEC[part]

    // Part 1 và 2 hầu như không có text trên giấy — options nằm trong audio.
    // Nên KHÔNG bắt buộc opt_a/b/c ở hai part đó (CLAUDE.md §3).
    if (part >= 3) {
      for (const [name, val] of [['opt_a', q.optA], ['opt_b', q.optB], ['opt_c', q.optC]] as const) {
        if (val === null) issues.push({ ...at, message: `${name} rỗng` })
      }
      if (spec.options === 4 && q.optD === null) {
        issues.push({ ...at, message: 'opt_d rỗng (part này có 4 đáp án)' })
      }
    }

    if (spec.options === 3 && q.optD !== null) {
      issues.push({
        ...at,
        message: `Part ${part} chỉ có 3 đáp án nhưng opt_d có nội dung: "${truncate(q.optD)}"`,
      })
    }
  }
  return issues
}

/**
 * Media: part nào cần audio/ảnh, file có tồn tại trên đĩa, và ĐUÔI có được phép.
 *
 * Kiểm đuôi ở ĐÂY chứ không chỉ lúc upload: `.wav` tồn tại trên đĩa thì đi qua hết
 * validator, in "✓ không lỗi nào", rồi chết giữa lúc upload — sau khi đã có file
 * lên bucket. Ở đây nó thành một lỗi có SỐ DÒNG EXCEL, đúng trước khi chạm mạng.
 */
export function checkMedia(groups: GroupRow[], mediaDir: string): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  for (const g of groups) {
    const at = { sheet: 'Groups' as const, row: g.excelRow }
    if (g.part === null || g.part < 1 || g.part > 7) continue
    const spec = PART_SPEC[g.part as keyof typeof PART_SPEC]

    if (spec.needsAudio && g.audioFile === null) {
      issues.push({ ...at, message: `Part ${g.part} bắt buộc có audio_file` })
    }
    if (spec.needsImage && g.imageFile === null) {
      issues.push({ ...at, message: `Part ${g.part} bắt buộc có image_file` })
    }
    if (!spec.needsAudio && g.audioFile !== null) {
      issues.push({
        ...at,
        message: `Part ${g.part} không dùng audio nhưng audio_file = "${g.audioFile}" — nhập lẫn dòng?`,
      })
    }
    // Kiểm ngược cho ẢNH cũng vậy. Trước đây chỉ audio có chiều này, nên một
    // image_file đặt vào dòng Part 5 (part không có ảnh) đi qua im lặng rồi trở
    // thành một file upload lên bucket mà không có gì tham chiếu tới.
    if (!spec.needsImage && g.part !== 7 && g.imageFile !== null) {
      issues.push({
        ...at,
        message: `Part ${g.part} không dùng ảnh nhưng image_file = "${g.imageFile}" — nhập lẫn dòng?`,
      })
    }

    for (const [col, file] of [['audio_file', g.audioFile], ['image_file', g.imageFile]] as const) {
      if (file === null) continue
      if (!existsSync(join(mediaDir, file))) {
        issues.push({ ...at, message: `${col} "${file}" không tồn tại trong ${mediaDir}/` })
        continue
      }
      const ext = extname(file).toLowerCase()
      if (!ALLOWED_MEDIA_EXTS.includes(ext)) {
        issues.push({
          ...at,
          message:
            `${col} "${file}" có đuôi ${ext || '(không có)'} không được phép. ` +
            `Bucket chỉ nhận ${ALLOWED_MEDIA_EXTS.join(', ')} — chuyển đổi file trước khi import.`,
        })
      }
    }
  }
  return issues
}

/**
 * Mọi group trong cùng một Listening part phải trỏ về CÙNG một file audio.
 *
 * Vì sao bắt buộc: audio được cắt thành 4 file theo part (CLAUDE.md §6) và lưu ở
 * `exam_audio_parts` với PK (exam_id, part) — mỗi part đúng một hàng. Excel lại
 * khai audio theo từng group, nên nếu 13 group Part 3 khai 2 file khác nhau thì
 * importer không có cách nào chọn đúng. Luật này là điều kiện để phép chuẩn hoá
 * đó an toàn.
 */
export function checkAudioConsistentPerPart(groups: GroupRow[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const byPart = new Map<number, Map<string, number[]>>()

  for (const g of groups) {
    if (g.part === null || g.audioFile === null) continue
    if (!PART_SPEC[g.part as keyof typeof PART_SPEC]?.needsAudio) continue
    const files = byPart.get(g.part) ?? new Map<string, number[]>()
    files.set(g.audioFile, [...(files.get(g.audioFile) ?? []), g.excelRow])
    byPart.set(g.part, files)
  }

  for (const [part, files] of byPart) {
    if (files.size <= 1) continue
    const detail = [...files.entries()]
      .map(([file, rows]) => `"${file}" (dòng ${rows.join(', ')})`)
      .join(' và ')
    issues.push({
      sheet: 'Groups',
      row: files.values().next().value?.[0] ?? null,
      message:
        `Part ${part} khai ${files.size} file audio khác nhau: ${detail}. ` +
        'Mỗi part phải là MỘT file duy nhất (§6) — audio phát liền mạch theo part.',
    })
  }
  return issues
}

/**
 * Passage: không được có khoảng trống giữa các cột.
 *
 * passage_1 rỗng mà passage_2 có nội dung, hoặc passage_2 rỗng mà passage_3 có
 * nội dung → gần như luôn là nhập lệch ô, không phải chủ ý.
 */
export function checkPassages(groups: GroupRow[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  for (const g of groups) {
    const cells = g.passageCells
    const lastFilled = cells.reduce((acc, c, i) => (c !== null ? i : acc), -1)
    for (let i = 0; i < lastFilled; i++) {
      if (cells[i] === null) {
        issues.push({
          sheet: 'Groups',
          row: g.excelRow,
          message: `passage_${i + 1} rỗng nhưng passage_${lastFilled + 1} có nội dung — nhập lệch ô?`,
        })
      }
    }
    // Part 6 luôn có passage; Part 7 luôn có passage hoặc ảnh.
    if (g.part === 6 && lastFilled === -1) {
      issues.push({ sheet: 'Groups', row: g.excelRow, message: 'Part 6 bắt buộc có passage' })
    }
    if (g.part === 7 && lastFilled === -1 && g.imageFile === null) {
      issues.push({
        sheet: 'Groups',
        row: g.excelRow,
        message: 'Part 7 phải có passage hoặc image_file (layout email/form mang nghĩa → nên crop ảnh)',
      })
    }
  }
  return issues
}

function truncate(s: string, n = 40): string {
  return s.length <= n ? s : `${s.slice(0, n)}…`
}
