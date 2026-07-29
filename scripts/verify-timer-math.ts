/**
 * Test `timer-math.ts` — hiệu chỉnh lệch giờ máy học sinh.
 *
 * Vì sao đáng test: học sinh thi TẠI NHÀ, trên máy của mình. Một máy lệch giờ 10
 * phút không phải chuyện lạ, và nếu đếm ngược không hiệu chỉnh thì em ấy mất
 * trắng 10 phút làm bài — không có lỗi nào hiện ra, chỉ là đồng hồ hết sớm.
 *
 * Chạy: npm run verify:timer-math
 */
import {
  computeClockSkewMs,
  formatCountdown,
  secondsUntil,
  serverNowMs,
} from '../src/features/exam/timer-math.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const want = h.want

const SERVER_NOW = '2026-07-29T02:00:00.000Z'
const SERVER_MS = new Date(SERVER_NOW).getTime()
/** Reading còn đủ 75 phút tính từ SERVER_NOW. */
const DEADLINE = new Date(SERVER_MS + 4500_000).toISOString()

// ── đo lệch ─────────────────────────────────────────────────────────────────
console.log('\n══ đo lệch đồng hồ ══')
{
  want(computeClockSkewMs(SERVER_NOW, SERVER_MS) === 0, 'đồng hồ khớp → lệch 0')
}
{
  // Máy học sinh CHẠY NHANH 10 phút → skew âm.
  const skew = computeClockSkewMs(SERVER_NOW, SERVER_MS + 600_000)
  want(skew === -600_000, 'máy nhanh 10 phút → skew -600000ms', String(skew))
}
{
  // Máy học sinh CHẠY CHẬM 10 phút → skew dương.
  const skew = computeClockSkewMs(SERVER_NOW, SERVER_MS - 600_000)
  want(skew === 600_000, 'máy chậm 10 phút → skew +600000ms', String(skew))
}
{
  // serverNow rác → KHÔNG hiệu chỉnh, chứ không lan NaN ra toàn bộ đồng hồ.
  want(computeClockSkewMs('không phải ngày', SERVER_MS) === 0, 'serverNow rác → skew 0, không NaN')
}
{
  const back = serverNowMs(SERVER_MS + 600_000, -600_000)
  want(back === SERVER_MS, 'skew khôi phục đúng giờ server', String(back))
}

// ── đếm ngược ───────────────────────────────────────────────────────────────
console.log('\n══ đếm ngược ══')
{
  want(secondsUntil(DEADLINE, SERVER_MS, 0) === 4500, 'đồng hồ khớp → còn 4500s')
}
{
  // ĐÂY LÀ PHÉP THỬ QUAN TRỌNG NHẤT của file này.
  // Máy nhanh 10 phút. KHÔNG hiệu chỉnh thì thấy 3900s (mất 600s oan).
  const clientNow = SERVER_MS + 600_000
  const skew = computeClockSkewMs(SERVER_NOW, clientNow)
  want(
    secondsUntil(DEADLINE, clientNow, skew) === 4500,
    'máy nhanh 10 phút → VẪN còn 4500s (không mất giờ oan)',
    String(secondsUntil(DEADLINE, clientNow, skew)),
  )
  // Đối chứng: không hiệu chỉnh thì đúng là mất 600s. Chứng minh phép thử trên
  // thực sự nhờ hiệu chỉnh mà đúng, không phải tình cờ.
  want(
    secondsUntil(DEADLINE, clientNow, 0) === 3900,
    'ĐỐI CHỨNG: bỏ hiệu chỉnh thì mất đúng 600s',
    String(secondsUntil(DEADLINE, clientNow, 0)),
  )
}
{
  // Máy chậm 10 phút: không hiệu chỉnh sẽ TẶNG THÊM 600s.
  const clientNow = SERVER_MS - 600_000
  const skew = computeClockSkewMs(SERVER_NOW, clientNow)
  want(
    secondsUntil(DEADLINE, clientNow, skew) === 4500,
    'máy chậm 10 phút → VẪN 4500s (không được tặng giờ)',
    String(secondsUntil(DEADLINE, clientNow, skew)),
  )
  want(
    secondsUntil(DEADLINE, clientNow, 0) === 5100,
    'ĐỐI CHỨNG: bỏ hiệu chỉnh thì được tặng 600s',
    String(secondsUntil(DEADLINE, clientNow, 0)),
  )
}
{
  // Biên: đúng giây hết giờ, và quá giờ.
  want(secondsUntil(DEADLINE, SERVER_MS + 4500_000, 0) === 0, 'đúng giây hết → 0')
  want(secondsUntil(DEADLINE, SERVER_MS + 4499_000, 0) === 1, 'còn 1s → 1')
  want(secondsUntil(DEADLINE, SERVER_MS + 9000_000, 0) === 0, 'quá giờ → 0, KHÔNG âm')
}
{
  want(secondsUntil(null, SERVER_MS, 0) === null, 'chưa có deadline → null (khác 0)')
  want(secondsUntil('rác', SERVER_MS, 0) === null, 'deadline rác → null, không NaN')
}
{
  // Sai lệch phải < 2s so với server (tiêu chí thành công của phase 05).
  // Mô phỏng độ trễ mạng 800ms: payload rời server 800ms trước khi client đo.
  const clientNow = SERVER_MS + 800
  const skew = computeClockSkewMs(SERVER_NOW, clientNow)
  const left = secondsUntil(DEADLINE, clientNow, skew)
  want(left !== null && Math.abs(left - 4500) < 2, 'trễ mạng 800ms → lệch < 2s', String(left))
}

// ── định dạng ───────────────────────────────────────────────────────────────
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

// ── TEST CHÍNH CÁI HARNESS ──────────────────────────────────────────────────
console.log('\n══ harness tự kiểm ══')
want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary('toàn bộ phép thử timer-math đúng'))
