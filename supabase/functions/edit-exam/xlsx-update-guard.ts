import type { MatchedPairs, WrongFileGuard } from './xlsx-update-types.ts'

// Calibrated on 21 different ETS test pairs: always >= 99% of cells differ; a big typo pass stays < 2%.
export const WRONG_FILE_MAX_CHANGED_RATIO = 0.1

// Much stronger than the diff's compare: case, punctuation and spacing edits must not count as "other exam".
export function guardNormalize(s: string | null): string {
  return (s ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function measureWrongFile(pairs: MatchedPairs): WrongFileGuard {
  let compared = 0
  let changed = 0
  const cell = (before: string | null, after: string | null) => {
    const a = guardNormalize(before)
    const b = guardNormalize(after)
    if (a === '' && b === '') return
    compared++
    if (a !== b) changed++
  }

  for (const { db, file } of pairs.questions) {
    // Questions 1-31 carry no printed text (audio only), so only 32+ identify the exam.
    if (db.question_no < 32) continue
    cell(db.question_text, file.questionText)
    cell(db.option_a, file.optA)
    cell(db.option_b, file.optB)
    cell(db.option_c, file.optC)
    cell(db.option_d, file.optD)
  }
  for (const { db, file } of pairs.groups) {
    cell(db.passages.join('\n'), file.passageCells.filter((p) => p !== null).join('\n'))
    cell(db.transcript, file.transcript)
  }

  const allowed = Math.floor(compared * WRONG_FILE_MAX_CHANGED_RATIO + 1e-9)
  return {
    comparedCells: compared,
    changedCells: changed,
    ratio: compared === 0 ? 0 : changed / compared,
    limit: WRONG_FILE_MAX_CHANGED_RATIO,
    blocked: changed > allowed,
  }
}
