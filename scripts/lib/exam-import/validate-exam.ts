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
  media: MediaProbe
  // Content-only update: media columns are ignored, so media rules and the Part 6/7 image fallback are skipped.
  ignoreMediaColumns?: boolean
}

export function validateExam(
  wb: ParsedWorkbook,
  { media, ignoreMediaColumns = false }: ValidateOptions,
): ValidationIssue[] {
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
    ...(ignoreMediaColumns ? [] : checkMedia(groups, media)),
    ...(ignoreMediaColumns ? [] : checkAudioUniquePerGroup(groups)),
    ...checkPassages(groups, { requireContentForReading: !ignoreMediaColumns }),
  ]

  const sheetOrder = { '(tổng thể)': 0, Groups: 1, Questions: 2 } as const
  return issues.sort(
    (a, b) => sheetOrder[a.sheet] - sheetOrder[b.sheet] || (a.row ?? 0) - (b.row ?? 0),
  )
}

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
