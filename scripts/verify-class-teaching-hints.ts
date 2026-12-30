import { isInactive } from '../src/features/teacher/classes/class-activity.ts'
import { mostMissed, weakestParts } from '../src/features/teacher/classes/teaching-hints.ts'
import { accuracyLevel } from '../src/features/teacher/stats/accuracy-level.ts'
import { defaultMin } from '../src/features/teacher/stats/stats-schema.ts'
import type { StatsPart, WrongRow } from '../src/features/teacher/stats/use-practice-stats-filtered.ts'
import { makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const want = h.want

const part = (p: number, answered: number, correct: number): StatsPart => ({ part: p, answered, correct })
const wrong = (question_no: number, answered: number, wrongCount: number, p = 5): WrongRow => ({
  exam_id: 'e', exam_title: 'Đề', question_no, part: p, answered, wrong: wrongCount, skipped: 0, students_answered: 0, students_wrong: 0,
})
const DAY = 24 * 60 * 60 * 1000
const daysAgo = (d: number) => new Date(Date.now() - d * DAY).toISOString()

console.log('══ Part yếu nhất ══')
{
  const weak = weakestParts([part(1, 100, 50), part(2, 100, 30), part(3, 100, 90), part(4, 100, 60)])
  want(weak.map((w) => w.part).join() === '2,1', 'lấy hai Part thấp nhất, thấp trước')
  want(weak[0].percent === 30, 'phần trăm làm tròn đúng (30%)')
}
{
  const weak = weakestParts([part(1, 19, 0), part(2, 100, 80), part(3, 100, 70)])
  want(weak.every((w) => w.part !== 1), 'Part dưới 20 lượt trả lời bị loại')
}
{
  const weak = weakestParts([part(5, 50, 25), part(2, 50, 25)])
  want(weak.map((w) => w.part).join() === '2,5', 'bằng điểm thì xếp theo số Part')
}
{
  want(weakestParts([part(1, 5, 0)]).length === 0, 'mọi Part thiếu dữ liệu → không có gợi ý')
  want(weakestParts([]).length === 0, 'không có Part nào → rỗng')
  want(weakestParts([part(3, 100, 100)]).length === 1, 'một Part đủ dữ liệu vẫn trả về một mục')
}

console.log('\n══ Câu sai nhiều nhất ══')
{
  want(mostMissed([wrong(7, 40, 30), wrong(8, 40, 10)])?.question_no === 7, 'lấy dòng đầu tiên có lượt sai (RPC đã sắp)')
  want(mostMissed([wrong(1, 12, 0), wrong(2, 12, 4)])?.question_no === 2, 'bỏ qua dòng có 0 lượt sai')
  want(mostMissed([wrong(1, 12, 0)]) === null, 'không câu nào sai → null, ẩn gợi ý')
  want(mostMissed([]) === null, 'danh sách rỗng → null')
}

console.log('\n══ Chưa hoạt động 7 ngày ══')
{
  want(isInactive(null) === true, 'chưa học lần nào → chưa hoạt động')
  want(isInactive(daysAgo(1)) === false, 'học hôm qua → đang hoạt động')
  want(isInactive(daysAgo(6)) === false, 'sáu ngày trước → vẫn hoạt động')
  want(isInactive(new Date(Date.now() - 7 * DAY + 60_000).toISOString()) === false, 'sát mốc 7 ngày (còn 1 phút) → chưa tính')
  want(isInactive(new Date(Date.now() - 7 * DAY - 60_000).toISOString()) === true, 'quá mốc 7 ngày 1 phút → chưa hoạt động')
  want(isInactive(daysAgo(30)) === true, 'ba mươi ngày trước → chưa hoạt động')
}

console.log('\n══ Mức chính xác và ngưỡng mặc định ══')
{
  const levels = [100, 80, 79, 65, 64, 50, 49, 0].map(accuracyLevel)
  want(levels.join() === 'good,good,fair,fair,weak,weak,poor,poor', 'ranh giới mức 80/65/50', levels.join())
  want(defaultMin(null) === '10' && defaultMin('first') === '3' && defaultMin('latest') === '3',
    'ngưỡng mặc định thấp hơn khi mỗi em chỉ tính một câu trả lời')
}

process.exit(h.summary('hàm thuần của tổng quan lớp đúng'))
