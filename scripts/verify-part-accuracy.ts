import { buildPartAccuracy } from '../src/features/practice/part-accuracy.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const want = h.want
const stats = (parts: { part: number; correct: number; total: number }[]) => ({
  submittedAttempts: parts.length > 0 ? 1 : 0,
  parts,
})

console.log('══ chưa có dữ liệu ══')
{
  const none = buildPartAccuracy([2, 5, 6], null)
  want(none.rows.length === 3, 'mỗi Part của đề một dòng', String(none.rows.length))
  want(none.rows.every((r) => r.percent === null && r.total === 0), 'Part chưa luyện → percent null')
  want(none.weakest === null, 'không có Part yếu nhất')
  const empty = buildPartAccuracy([5], stats([]))
  want(empty.rows[0].percent === null && empty.weakest === null, 'stats rỗng cũng như chưa luyện')
}

console.log('\n══ làm tròn, tone ══')
{
  const r = buildPartAccuracy([1, 5], stats([{ part: 1, correct: 1, total: 3 }, { part: 5, correct: 2, total: 3 }]))
  want(r.rows[0].percent === 33, '1/3 → 33%', String(r.rows[0].percent))
  want(r.rows[1].percent === 67, '2/3 → 67%', String(r.rows[1].percent))
  want(r.rows[0].tone === 'listening' && r.rows[1].tone === 'reading', 'Part 1–4 listening, 5–7 reading')
  want(buildPartAccuracy([4, 5], null).rows.map((x) => x.tone).join() === 'listening,reading', 'ranh giới Part 4/5')
}

console.log('\n══ Part yếu nhất ══')
{
  const one = buildPartAccuracy([2, 5], stats([{ part: 5, correct: 1, total: 4 }]))
  want(one.weakest === null, '< 2 Part có dữ liệu → không weakest')
  want(one.rows[0].percent === null, 'Part còn lại vẫn "chưa luyện"')

  const two = buildPartAccuracy([2, 5, 6], stats([
    { part: 2, correct: 9, total: 10 }, { part: 5, correct: 3, total: 10 },
  ]))
  want(two.weakest?.part === 5, '≥ 2 Part → weakest là Part thấp nhất', String(two.weakest?.part))
  want(two.weakest?.percent === 30, 'weakest mang theo %', String(two.weakest?.percent))

  const tie = buildPartAccuracy([2, 5, 6], stats([
    { part: 6, correct: 1, total: 2 }, { part: 2, correct: 5, total: 10 }, { part: 5, correct: 9, total: 10 },
  ]))
  want(tie.weakest?.part === 2, 'hoà → Part số nhỏ', String(tie.weakest?.part))

  // 66.5% vs 67%-rounded: raw ratio decides, not the rounded percent
  const close = buildPartAccuracy([5, 6], stats([
    { part: 5, correct: 133, total: 200 }, { part: 6, correct: 2, total: 3 },
  ]))
  want(close.weakest?.part === 5, 'so tỉ lệ thô (66.5% < 66.67%), không so số đã làm tròn', String(close.weakest?.part))
}

console.log('\n══ Part lạ ngoài exam.parts ══')
{
  const r = buildPartAccuracy([5], stats([{ part: 3, correct: 1, total: 2 }, { part: 5, correct: 2, total: 2 }]))
  want(r.rows.map((x) => x.part).join() === '3,5', 'Part 3 (lạ) vẫn hiện, sắp tăng', r.rows.map((x) => x.part).join())
  want(r.rows[0].percent === 50, 'Part lạ có % đúng')
}

console.log('\n══ harness tự kiểm ══')
want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary('part-accuracy đúng — mẫu số, làm tròn, Part yếu nhất'))
