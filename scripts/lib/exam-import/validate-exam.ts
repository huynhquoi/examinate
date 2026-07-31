/**
 * Điều phối toàn bộ luật validate và sắp xếp lỗi để GV đọc được.
 *
 * Luật nằm ở validate-exam-structure.ts và validate-question-rows.ts.
 *
 * GIỚI HẠN PHẢI BIẾT: validator KHÔNG bắt được đáp án sai. Nó đếm được số câu,
 * số group, format, tính liên tục — nhưng một ô ghi B trong khi đúng là C thì
 * mọi luật đều thấy hợp lệ. Biện pháp duy nhất là cột `answer_check` (nhập lần 2
 * độc lập) trong checkAnswers. Đừng bỏ cột đó vì thấy "mất công nhập hai lần".
 */
import type { ParsedWorkbook, ValidationIssue } from './exam-import-types.ts'
import {
  checkDeclaredPartMatchesQuestions,
  checkGroupKeysUnique,
  checkGroupLinkage,
  checkOrderIndex,
  checkPartCounts,
  checkQuestionNumbering,
} from './validate-exam-structure.ts'
import {
  checkAnswers,
  checkAudioUniquePerGroup,
  checkMedia,
  checkOptions,
  checkPassages,
  type MediaProbe,
} from './validate-question-rows.ts'

export type ValidateOptions = {
  /**
   * Cách kiểm file media có tồn tại. `null` = không kiểm được (Edge Function không
   * có đĩa) — xem `MediaProbe`.
   */
  media: MediaProbe
}

export function validateExam(wb: ParsedWorkbook, { media }: ValidateOptions): ValidationIssue[] {
  const { groups, questions } = wb

  const issues = [
    ...checkGroupKeysUnique(groups),
    ...checkGroupLinkage(groups, questions),
    ...checkQuestionNumbering(questions),
    ...checkPartCounts(groups, questions),
    ...checkDeclaredPartMatchesQuestions(groups, questions),
    ...checkOrderIndex(groups),
    ...checkAnswers(questions),
    ...checkOptions(questions),
    ...checkMedia(groups, media),
    ...checkAudioUniquePerGroup(groups),
    ...checkPassages(groups),
  ]

  // Lỗi tổng thể lên trước (chúng thường là nguyên nhân gốc), rồi theo sheet và
  // số dòng — để GV sửa tuần tự từ trên xuống trong Excel.
  const sheetOrder = { '(tổng thể)': 0, Groups: 1, Questions: 2 } as const
  return issues.sort(
    (a, b) => sheetOrder[a.sheet] - sheetOrder[b.sheet] || (a.row ?? 0) - (b.row ?? 0),
  )
}

/** Gom lỗi thành text để in ra terminal. */
export function formatIssues(issues: ValidationIssue[], maxShown = 40): string {
  if (issues.length === 0) return ''
  const lines = issues
    .slice(0, maxShown)
    .map((i) => `  ${i.sheet}${i.row !== null ? ` dòng ${i.row}` : ''}: ${i.message}`)
  if (issues.length > maxShown) {
    lines.push(`  … và ${issues.length - maxShown} lỗi nữa`)
  }
  return lines.join('\n')
}
