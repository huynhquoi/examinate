/**
 * Nguồn DUY NHẤT quyết định bộ ô của một group Listening — dùng CHUNG bởi
 * `dictation-start` (sinh `markedText` để trả cho client) và `dictation-submit`
 * (tính LẠI từ DB để chấm, KHÔNG tin `markedText`/`blankCount` client gửi lên) —
 * một bản code cho cả hai phía (DRY, phase-04.md KI2).
 *
 * GV đã đánh dấu tay (`template` có ≥1 cặp `[ ]`) → dùng NGUYÊN VĂN template đó,
 * `blankSource: 'teacher'`. Chưa đánh dấu → tự đục CỐ ĐỊNH theo `groupId`
 * (`seededRng`, KI3), `blankSource: 'auto'`.
 */
import { buildCloze, DEFAULT_BLANK_RATE } from './blank-transcript.ts'
import { clozeToMarkedText, countMarks } from './marked-text.ts'
import { seededRng } from './seeded-rng.ts'

export type DictationBlankSource = 'teacher' | 'auto'

export type ResolvedDictationCloze = {
  markedText: string
  blankSource: DictationBlankSource
}

export function resolveMarkedText(args: {
  transcript: string
  template: string | null
  groupId: string
}): ResolvedDictationCloze {
  if (args.template !== null && countMarks(args.template) > 0) {
    return { markedText: args.template, blankSource: 'teacher' }
  }

  const cloze = buildCloze(args.transcript, {
    rate: DEFAULT_BLANK_RATE,
    rng: seededRng(args.groupId),
  })
  return { markedText: clozeToMarkedText(cloze), blankSource: 'auto' }
}
