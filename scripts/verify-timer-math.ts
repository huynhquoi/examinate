import { COUNTDOWN_WARNING_SECONDS, formatCountdown } from '../src/features/exam/timer-math.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const want = h.want

console.log('\n══ formatCountdown ══')
{
  want(formatCountdown(4500) === '1:15:00', '4500s → 1:15:00', formatCountdown(4500))
  want(formatCountdown(2700) === '45:00', '2700s → 45:00', formatCountdown(2700))
  want(formatCountdown(3600) === '1:00:00', 'đúng 1 giờ → 1:00:00', formatCountdown(3600))
  want(formatCountdown(3599) === '59:59', 'dưới 1 giờ → mm:ss', formatCountdown(3599))
  want(formatCountdown(59) === '00:59', '59s → 00:59', formatCountdown(59))
  want(formatCountdown(0) === '00:00', '0 → 00:00', formatCountdown(0))
  want(formatCountdown(-5) === '00:00', 'âm → 00:00, không hiện dấu trừ', formatCountdown(-5))
}

console.log('\n══ COUNTDOWN_WARNING_SECONDS ══')
{
  want(COUNTDOWN_WARNING_SECONDS === 300, 'ngưỡng cảnh báo = 5 phút', String(COUNTDOWN_WARNING_SECONDS))
}

console.log('\n══ harness tự kiểm ══')
want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary('toàn bộ phép thử timer-math đúng'))
