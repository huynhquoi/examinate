/**
 * Validate + số liệu tổng hợp cho một workbook đã parse.
 *
 * Dùng cho CẢ `read` và `import` — hai bước phải nói CÙNG một điều, bằng không GV thấy
 * "sạch" rồi bấm nhập lại nhận lỗi. Một hàm, hai đường vào.
 */
import { collectMediaFileNames } from '../../../scripts/lib/exam-import/build-import-payload.ts'
import type { ParsedWorkbook } from '../../../scripts/lib/exam-import/exam-import-types.ts'
import { formatIssues, validateExam } from '../../../scripts/lib/exam-import/validate-exam.ts'
import { partForQuestionNo } from '../../../src/lib/toeic-constants.ts'

export function validateAndSummarise(wb: ParsedWorkbook, mediaNames: Set<string>) {
  const issues = validateExam(wb, {
    // Không có đĩa, nhưng CÓ danh sách file GV đã chọn — đủ để kiểm "file được tham
    // chiếu có tồn tại". Rỗng thì bỏ riêng phép thử đó (xem `MediaProbe`).
    media:
      mediaNames.size > 0
        ? { exists: (f) => mediaNames.has(f), where: 'các file bạn đã chọn' }
        : null,
  })

  const referenced = collectMediaFileNames(wb)
  const missing = referenced.filter((f) => !mediaNames.has(f))

  return {
    ok: issues.length === 0 && missing.length === 0,
    summary: summarise(wb),
    mediaFiles: referenced,
    missingMedia: missing,
    issueCount: issues.length,
    issues: issues.slice(0, 80),
    issuesText: formatIssues(issues, 80),
  }
}

/** Số liệu để GV đối chiếu với sách TRƯỚC khi bấm nhập. */
function summarise(wb: ParsedWorkbook) {
  const byPart = new Map<number, { groups: number; questions: number; audioFiles: number }>()
  const bump = (part: number, key: 'groups' | 'questions' | 'audioFiles') => {
    const cur = byPart.get(part) ?? { groups: 0, questions: 0, audioFiles: 0 }
    byPart.set(part, { ...cur, [key]: cur[key] + 1 })
  }

  for (const g of wb.groups) {
    if (g.part === null) continue
    bump(g.part, 'groups')
    if (g.audioFile !== null) bump(g.part, 'audioFiles')
  }
  for (const q of wb.questions) {
    // Dùng đúng hàm validator dùng — khai lại dải câu ở đây là bản thứ hai của bảng
    // hằng số §3, và bản trôi đi sẽ là bản không ai test.
    const part = q.questionNo === null ? null : partForQuestionNo(q.questionNo)
    if (part !== null) bump(part, 'questions')
  }

  return {
    totalGroups: wb.groups.length,
    totalQuestions: wb.questions.length,
    parts: [...byPart.entries()].sort(([a], [b]) => a - b).map(([part, v]) => ({ part, ...v })),
  }
}
