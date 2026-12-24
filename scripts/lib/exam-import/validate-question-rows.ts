import { PART_SPEC, partForQuestionNo, validAnswersForPart } from '../../../src/lib/toeic-constants.ts'
import type { GroupRow, QuestionRow, ValidationIssue } from './exam-import-types.ts'
import { ALLOWED_MEDIA_EXTS } from './media-extensions.ts'

export type MediaProbe = {
  exists: (fileName: string) => boolean
  where: string
} | null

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

export function checkOptions(questions: QuestionRow[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  for (const q of questions) {
    if (q.questionNo === null) continue
    const part = partForQuestionNo(q.questionNo)
    if (part === null) continue
    const at = { sheet: 'Questions' as const, row: q.excelRow }
    const spec = PART_SPEC[part]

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

export function checkMedia(groups: GroupRow[], probe: MediaProbe): ValidationIssue[] {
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

    for (const [col, file] of [['audio_file', g.audioFile], ['image_file', g.imageFile]] as const) {
      if (file === null) continue
      if (probe !== null && !probe.exists(file)) {
        issues.push({ ...at, message: `${col} "${file}" không tồn tại trong ${probe.where}` })
        continue
      }
      const ext = (file.match(/\.[^.]*$/)?.[0] ?? '').toLowerCase()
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

export function checkAudioUniquePerGroup(groups: GroupRow[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const rowsByFile = new Map<string, number[]>()

  for (const g of groups) {
    if (g.audioFile === null) continue
    rowsByFile.set(g.audioFile, [...(rowsByFile.get(g.audioFile) ?? []), g.excelRow])
  }

  for (const [file, rows] of rowsByFile) {
    if (rows.length <= 1) continue
    issues.push({
      sheet: 'Groups',
      row: rows[1],
      message:
        `audio_file "${file}" dùng ở ${rows.length} group (dòng ${rows.join(', ')}). ` +
        'Mỗi group Listening phải có file audio RIÊNG — copy cùng một file xuống nhiều ' +
        'dòng làm học sinh nghe lại một câu nhiều lần, và tổng độ dài băng bị đếm trùng ' +
        'nên deadline sai theo.',
    })
  }
  return issues
}

export function checkPassages(
  groups: GroupRow[],
  { requireContentForReading = true }: { requireContentForReading?: boolean } = {},
): ValidationIssue[] {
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
    const needsContent = requireContentForReading && (g.part === 6 || g.part === 7)
    if (needsContent && lastFilled === -1 && g.imageFile === null) {
      issues.push({
        sheet: 'Groups',
        row: g.excelRow,
        message:
          `Part ${g.part} phải có passage hoặc image_file ` +
          '(layout email/form/bảng biểu mang nghĩa → nên crop ảnh)',
      })
    }
  }
  return issues
}

function truncate(s: string, n = 40): string {
  return s.length <= n ? s : `${s.slice(0, n)}…`
}
