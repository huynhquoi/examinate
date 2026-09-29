/**
 * Test `practice-step-params.ts` — đọc/kiểm `?parts=&timer=` của `setup`/`do`
 * (`/practice/:examId/...`). Query sai → route đá về trang đề, nên mọi nhánh `ok: false`
 * ở đây là một URL bookmark/gõ tay không được mở lượt luyện tập nào.
 *
 * Chạy: npm run verify:practice-step-params
 */
import {
  buildPracticeDoSearch,
  parsePracticeStepParams,
  TIMER_PRESET_SECONDS,
} from '../src/features/practice/practice-step-params.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const want = h.want

const ALL_PARTS = [1, 2, 3, 4, 5, 6, 7]
const parse = (query: string, examParts = ALL_PARTS) => parsePracticeStepParams(new URLSearchParams(query), examParts)
const show = (r: ReturnType<typeof parse>) => JSON.stringify(r)

console.log('\n══ full test (không query) ══')
{
  const r = parse('')
  want(r.ok && r.value.parts === null && r.value.timer === null, 'không query → full test, không timer', show(r))
  want(!parse('timer=900').ok, 'full test kèm timer → sai', show(parse('timer=900')))
}

console.log('\n══ parts ══')
{
  const r = parse('parts=5')
  want(r.ok && r.value.parts?.join() === '5' && r.value.timer === null, 'một part hợp lệ', show(r))
  const sorted = parse('parts=7,5,6')
  want(sorted.ok && sorted.value.parts?.join() === '5,6,7', 'nhiều part → sắp tăng', show(sorted))
  want(!parse('parts=5,5').ok, 'trùng part → sai', show(parse('parts=5,5')))
  want(!parse('parts=0').ok, 'part 0 → sai', show(parse('parts=0')))
  want(!parse('parts=8').ok, 'part 8 → sai', show(parse('parts=8')))
  want(!parse('parts=1.5').ok, 'không nguyên → sai', show(parse('parts=1.5')))
  want(!parse('parts=abc').ok, 'không phải số → sai', show(parse('parts=abc')))
  want(!parse('parts=').ok, 'parts rỗng → sai', show(parse('parts=')))
  want(!parse('parts=5,').ok, 'dấu phẩy thừa → sai', show(parse('parts=5,')))
  want(!parse('parts=5', [1, 2, 3, 4]).ok, 'part đề không có → sai', show(parse('parts=5', [1, 2, 3, 4])))
}

console.log('\n══ timer ══')
{
  for (const t of TIMER_PRESET_SECONDS) {
    const r = parse(`parts=5&timer=${t}`)
    want(r.ok && r.value.timer === t, `preset ${t}s hợp lệ khi có part Đọc`, show(r))
  }
  want(!parse('parts=5&timer=600').ok, 'timer ngoài preset → sai', show(parse('parts=5&timer=600')))
  want(!parse('parts=5&timer=abc').ok, 'timer không phải số → sai', show(parse('parts=5&timer=abc')))
  want(!parse('parts=1,2&timer=900').ok, 'chỉ part Nghe kèm timer → sai', show(parse('parts=1,2&timer=900')))
  const mixed = parse('parts=1,5&timer=1800')
  want(mixed.ok && mixed.value.timer === 1800, 'Nghe + Đọc kèm timer → hợp lệ', show(mixed))
}

console.log('\n══ buildPracticeDoSearch ══')
{
  want(buildPracticeDoSearch(null, null) === '', 'full test → chuỗi rỗng', buildPracticeDoSearch(null, null))
  const q = buildPracticeDoSearch([5, 6], 900)
  want(q === '?parts=5%2C6&timer=900', 'parts + timer', q)
  const round = parse(q.slice(1))
  want(round.ok && round.value.parts?.join() === '5,6' && round.value.timer === 900, 'build → parse khứ hồi', show(round))
  want(buildPracticeDoSearch([3], null) === '?parts=3', 'không timer → không có key timer', buildPracticeDoSearch([3], null))
}

console.log('\n══ harness tự kiểm ══')
want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary('toàn bộ phép thử practice-step-params đúng'))
