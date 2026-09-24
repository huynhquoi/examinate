/**
 * Test `summarize-practice-result.ts` — HÀM THUẦN, không chạm DB/Edge Function.
 * Phase 03 (`plans/260923-1557-chuyen-app-sang-luyen-tap/phase-03-...md`, Key
 * Insight 4 + Implementation Steps #3).
 *
 * Bốn điều phải đúng:
 *   1. Bỏ qua (`selected === null`) KHÔNG được tính là Sai.
 *   2. `accuracy` = đúng/tổng câu TRONG PHẠM VI, làm tròn, `total=0` → 0 (không NaN).
 *   3. `byPart` sắp part tăng dần, đủ part khi input phủ cả 7 part (full test).
 *   4. `questionNos` mỗi part đã sắp tăng dần, bất kể thứ tự input.
 *
 * Chạy: npm run verify:practice-result-summary
 */
import type { ReviewQuestion } from '../src/features/result/result-types.ts'
import {
  classifyPracticeQuestion,
  summarizePracticeResult,
} from '../src/features/result/practice-result/summarize-practice-result.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const want = h.want

let seq = 0
function mkQ(overrides: Partial<ReviewQuestion> & { part: number }): ReviewQuestion {
  seq += 1
  return {
    id: `q-${seq}`,
    group_id: `g-${overrides.part}`,
    question_no: seq,
    question_text: null,
    option_a: 'a',
    option_b: 'b',
    option_c: 'c',
    option_d: 'd',
    correct_answer: 'A',
    explanation: null,
    selected: null,
    isCorrect: null,
    ...overrides,
  }
}

console.log('\n══ classifyPracticeQuestion: bỏ qua ≠ sai ══')
{
  const skipped = mkQ({ part: 5, selected: null, isCorrect: null })
  const correct = mkQ({ part: 5, selected: 'A', isCorrect: true })
  const wrong = mkQ({ part: 5, selected: 'B', isCorrect: false })

  want(classifyPracticeQuestion(skipped) === 'skipped', 'chưa chọn (selected=null) → skipped')
  want(classifyPracticeQuestion(correct) === 'correct', 'đã chọn + isCorrect=true → correct')
  want(classifyPracticeQuestion(wrong) === 'wrong', 'đã chọn + isCorrect=false → wrong')

  // Phòng thủ: đã chọn nhưng isCorrect=null (không nên xảy ra ở luyện tập — DB
  // is_correct NOT NULL, CLAUDE.md §4) vẫn phải phân loại được, không throw.
  const weird = mkQ({ part: 5, selected: 'C', isCorrect: null })
  want(classifyPracticeQuestion(weird) === 'wrong', 'đã chọn + isCorrect=null (lẽ ra không xảy ra) → wrong, không throw')
}

console.log('\n══ summarizePracticeResult: tổng + accuracy ══')
{
  const questions: ReviewQuestion[] = [
    mkQ({ part: 5, selected: 'A', isCorrect: true }),
    mkQ({ part: 5, selected: 'B', isCorrect: false }),
    mkQ({ part: 5, selected: null, isCorrect: null }),
    mkQ({ part: 5, selected: null, isCorrect: null }),
  ]
  const s = summarizePracticeResult(questions)

  want(s.total === 4, 'total = 4', String(s.total))
  want(s.correct === 1, 'correct = 1', String(s.correct))
  want(s.wrong === 1, 'wrong = 1', String(s.wrong))
  want(s.skipped === 2, 'skipped = 2 (KHÔNG gộp vào wrong)', String(s.skipped))
  want(s.accuracy === 25, 'accuracy = 1/4 = 25%, làm tròn', String(s.accuracy))
  want(s.byPart.length === 1 && s.byPart[0].part === 5, 'byPart chỉ có Part 5')
  want(
    s.byPart[0].correct === 1 && s.byPart[0].wrong === 1 && s.byPart[0].skipped === 2,
    'byPart[0] đúng/sai/bỏ qua khớp tổng',
  )
}

console.log('\n══ summarizePracticeResult: rỗng → total=0, accuracy=0 (không NaN) ══')
{
  const s = summarizePracticeResult([])
  want(s.total === 0, 'total = 0')
  want(s.correct === 0 && s.wrong === 0 && s.skipped === 0, 'mọi đếm = 0')
  want(s.accuracy === 0, 'accuracy = 0 (không NaN dù chia 0/0)', String(s.accuracy))
  want(s.byPart.length === 0, 'byPart rỗng')
}

console.log('\n══ summarizePracticeResult: full test — đủ 7 part, sắp tăng dần ══')
{
  // Input CỐ Ý không theo thứ tự part, và trong mỗi part câu cũng không theo thứ
  // tự question_no — summarize phải tự sắp cả hai.
  const questions: ReviewQuestion[] = [
    mkQ({ part: 7, question_no: 150, selected: 'A', isCorrect: true }),
    mkQ({ part: 1, question_no: 3, selected: 'A', isCorrect: true }),
    mkQ({ part: 1, question_no: 1, selected: null, isCorrect: null }),
    mkQ({ part: 7, question_no: 147, selected: 'B', isCorrect: false }),
    mkQ({ part: 4, question_no: 80, selected: 'A', isCorrect: true }),
    mkQ({ part: 2, question_no: 10, selected: 'A', isCorrect: true }),
    mkQ({ part: 3, question_no: 40, selected: 'A', isCorrect: true }),
    mkQ({ part: 5, question_no: 110, selected: 'A', isCorrect: true }),
    mkQ({ part: 6, question_no: 135, selected: 'A', isCorrect: true }),
  ]
  const s = summarizePracticeResult(questions)

  want(s.byPart.length === 7, 'đủ 7 part khi input phủ cả 7 part', String(s.byPart.length))
  want(
    s.byPart.every((row, i) => row.part === i + 1),
    'byPart sắp part TĂNG DẦN (1..7), bất kể thứ tự input',
    JSON.stringify(s.byPart.map((r) => r.part)),
  )

  const part1 = s.byPart.find((r) => r.part === 1)
  want(
    JSON.stringify(part1?.questionNos) === JSON.stringify([1, 3]),
    'Part 1: questionNos sắp tăng dần [1,3], bất kể thứ tự input',
    JSON.stringify(part1?.questionNos),
  )
  want(part1?.correct === 1 && part1?.skipped === 1, 'Part 1: 1 đúng, 1 bỏ qua')

  const part7 = s.byPart.find((r) => r.part === 7)
  want(
    JSON.stringify(part7?.questionNos) === JSON.stringify([147, 150]),
    'Part 7: questionNos sắp tăng dần [147,150]',
    JSON.stringify(part7?.questionNos),
  )
  want(part7?.correct === 1 && part7?.wrong === 1, 'Part 7: 1 đúng, 1 sai')

  want(s.total === 9, 'total = 9 câu', String(s.total))
  want(s.correct === 7 && s.wrong === 1 && s.skipped === 1, 'tổng đúng/sai/bỏ qua khớp toàn bộ input')
}

console.log('\n══ harness tự kiểm ══')
want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary('toàn bộ phép thử summarize-practice-result đúng'))
