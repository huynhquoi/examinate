import { collectMediaFileNames } from '../../../scripts/lib/exam-import/build-import-payload.ts'
import type { ParsedWorkbook } from '../../../scripts/lib/exam-import/exam-import-types.ts'
import { formatIssues, validateExam } from '../../../scripts/lib/exam-import/validate-exam.ts'
import { partForQuestionNo } from '../../../src/lib/toeic-constants.ts'

export function validateAndSummarise(wb: ParsedWorkbook, mediaNames: Set<string>) {
  const issues = validateExam(wb, {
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
    const part = q.questionNo === null ? null : partForQuestionNo(q.questionNo)
    if (part !== null) bump(part, 'questions')
  }

  return {
    totalGroups: wb.groups.length,
    totalQuestions: wb.questions.length,
    parts: [...byPart.entries()].sort(([a], [b]) => a - b).map(([part, v]) => ({ part, ...v })),
  }
}
