import { shouldBlockLeave } from '../src/hooks/should-block-leave-attempt.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const want = h.want

const DO = { pathname: '/practice/e1/do', search: '?parts=5' }
const block = (enabled: boolean, allowed: boolean, next: { pathname: string; search: string }) =>
  shouldBlockLeave({ enabled, allowed, currentLocation: DO, nextLocation: next })

console.log('\n══ guard bật (đã vào bài) ══')
want(block(true, false, { pathname: '/practice', search: '' }), 'rời sang trang khác → chặn')
want(block(true, false, { pathname: DO.pathname, search: '?parts=6' }), 'đổi query phạm vi lượt → chặn')
want(!block(true, false, DO), 'cùng path + query (vd chỉ đổi hash) → không chặn')
want(!block(true, true, { pathname: '/practice/e1/result', search: '' }), 'allowLeave() (nộp bài) → không chặn')

console.log('\n══ guard tắt (starting / lỗi practice-start) ══')
want(!block(false, false, { pathname: '/practice', search: '' }), 'rời sang trang khác → KHÔNG chặn')
want(!block(false, false, { pathname: '/practice/e1', search: '' }), 'về trang đề → KHÔNG chặn')

console.log('\n══ harness tự kiểm ══')
want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary('toàn bộ phép thử leave-attempt-guard đúng'))
