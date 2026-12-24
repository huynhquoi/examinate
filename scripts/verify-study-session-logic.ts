import type { ClientQuestion } from '../src/features/exam/exam-types.ts'
import type { StudyCheckResult, StudyGroup } from '../src/features/practice/practice-study-types.ts'
import {
  canCheck,
  isFinished,
  nextIndex,
  orderGroups,
  progressPercent,
  questionsOfGroup,
  toReviewGroup,
  toReviewQuestions,
} from '../src/features/practice/study-session-logic.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const want = h.want

const q = (id: string, group_id: string, no: number, part: number): ClientQuestion => ({
  id, group_id, part, question_no: no, question_text: null,
  option_a: 'a', option_b: 'b', option_c: 'c', option_d: part === 2 ? null : 'd',
})
const g = (id: string, part: number, order_index: number): StudyGroup => ({
  id, part, order_index, image_path: null, passages: [], audio_path: 'https://x/a.mp3', audio_duration_seconds: 30,
})

console.log('\n══ canCheck: cần chọn ĐỦ câu của nhóm ══')
const trio = [q('q1', 'g1', 32, 3), q('q2', 'g1', 33, 3), q('q3', 'g1', 34, 3)]
want(!canCheck(trio, {}), 'chưa chọn gì → không Kiểm tra')
want(!canCheck(trio, { q1: 'A', q2: 'B' }), 'thiếu 1 câu → không Kiểm tra')
want(canCheck(trio, { q1: 'A', q2: 'B', q3: 'C' }), 'đủ 3 câu → Kiểm tra')
want(canCheck([q('p2', 'g2', 7, 2)], { p2: 'C' }), 'Part 2 (3 lựa chọn): chọn C là đủ')
want(!canCheck([], {}), 'nhóm rỗng → không Kiểm tra')

console.log('\n══ Bỏ qua / hoàn thành ══')
want(nextIndex(0, 3) === 1, 'Bỏ qua → nhóm kế')
want(nextIndex(2, 3) === 3 && isFinished(3, 3), 'nhóm cuối → hoàn thành')
want(!isFinished(2, 3), 'còn nhóm → chưa hoàn thành')
want(nextIndex(3, 3) === 3, 'không vượt quá số nhóm')

console.log('\n══ thứ tự nhóm + câu ══')
const ordered = orderGroups([g('b', 5, 2), g('a', 3, 9), g('c', 5, 1)])
want(ordered.map((x) => x.id).join() === 'a,c,b', 'sắp theo part rồi order_index', ordered.map((x) => x.id).join())
want(questionsOfGroup([q('x2', 'g', 2, 5), q('y', 'o', 1, 5), q('x1', 'g', 1, 5)], 'g').map((x) => x.id).join() === 'x1,x2', 'câu của nhóm theo question_no')
want(progressPercent(5, 20) === 25 && progressPercent(0, 0) === 0 && progressPercent(9, 3) === 100, 'progressPercent')

console.log('\n══ map kết quả check → review ══')
const result: StudyCheckResult = {
  questions: [{ id: 'q1', selected: 'A', is_correct: false, correct_answer: 'B', explanation: 'vì sao' }],
  transcript: 'hello',
  session: { done: 1, total: 6, correct: 0 },
}
const [rq] = toReviewQuestions([trio[0], trio[1]], result)
want(toReviewQuestions([trio[0], trio[1]], result).length === 1, 'chỉ câu có kết quả được map')
want(rq.correct_answer === 'B' && rq.selected === 'A' && rq.isCorrect === false && rq.explanation === 'vì sao', 'giữ đáp án/giải thích/đúng-sai')
want(rq.option_a === 'a' && rq.question_no === 32, 'giữ nội dung câu hỏi')
const rg = toReviewGroup(g('g1', 3, 1), 'hello')
want(rg.audio_path === null && rg.transcript === 'hello', 'review group không có audio (player riêng) + có transcript')

console.log('\n══ harness tự kiểm ══')
want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary('logic phiên luyện tập đúng'))
