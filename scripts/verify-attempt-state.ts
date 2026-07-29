/**
 * Test `computeAttemptState` — toán deadline và state machine của lượt thi.
 *
 * Hàm thuần nên test được bằng Node dù nó sống trong supabase/functions.
 * Đây là nơi lỗi lệch-một-giây quyết định điểm của học sinh, nên nó cần test
 * chứ không phải chỉ cần review.
 *
 * Chạy: npm run verify:attempt-state
 */
import {
  computeAttemptState,
  type AttemptTiming,
} from '../supabase/functions/_shared/attempt-state.ts'

const EXAM = { duration_listening: 2700, duration_reading: 4500 } // 45' / 75'

const T0 = new Date('2026-07-29T02:00:00.000Z')
const at = (offsetSeconds: number) => new Date(T0.getTime() + offsetSeconds * 1000)
const iso = (offsetSeconds: number) => at(offsetSeconds).toISOString()

const base: AttemptTiming = {
  status: 'in_progress',
  expires_at: iso(86_400),
  listening_started_at: null,
  reading_started_at: null,
  stall_credit_seconds: 0,
}

let failed = 0
const want = (cond: boolean, label: string, detail = '') => {
  if (!cond) failed++
  console.log(`  ${cond ? 'PASS' : 'FAIL'}  ${label}${detail ? `  — ${detail}` : ''}`)
}

// ── pending / expired ───────────────────────────────────────────────────────
console.log('\n══ chưa bắt đầu / hết hạn ══')
{
  const s = computeAttemptState({ ...base, status: 'pending' }, EXAM, at(0))
  want(s.phase === 'not_started', 'pending + chưa mở → not_started', s.phase)
}
{
  const s = computeAttemptState({ ...base, status: 'pending', expires_at: iso(-1) }, EXAM, at(0))
  want(s.phase === 'expired', 'quá expires_at mà chưa bắt đầu → expired', s.phase)
}
{
  // Đã bắt đầu rồi thì expires_at KHÔNG còn cắt bài — deadline section mới cắt.
  const s = computeAttemptState(
    { ...base, expires_at: iso(-1), listening_started_at: iso(-60) },
    EXAM,
    at(0),
  )
  want(s.phase === 'listening', 'đã bắt đầu → expires_at không cắt giữa bài', s.phase)
}
{
  const s = computeAttemptState({ ...base, status: 'submitted' }, EXAM, at(0))
  want(s.phase === 'submitted', 'status submitted → submitted', s.phase)
}

// ── Listening ───────────────────────────────────────────────────────────────
console.log('\n══ Listening ══')
{
  const s = computeAttemptState({ ...base, listening_started_at: iso(0) }, EXAM, at(0))
  want(s.phase === 'listening', 'vừa bắt đầu → listening', s.phase)
  want(s.secondsRemaining === 2700, 'còn đúng 2700s', String(s.secondsRemaining))
  want(s.listeningOffsetSeconds === 0, 'offset = 0', String(s.listeningOffsetSeconds))
  want(s.readingDeadline === null, 'chưa có readingDeadline')
}
{
  const s = computeAttemptState({ ...base, listening_started_at: iso(0) }, EXAM, at(1337))
  want(s.listeningOffsetSeconds === 1337, 'resume giữa bài → offset = 1337s', String(s.listeningOffsetSeconds))
  want(s.secondsRemaining === 2700 - 1337, `còn ${2700 - 1337}s`, String(s.secondsRemaining))
}
{
  // stall credit làm DEADLINE lùi ra, nhưng audio vẫn chỉ dài 45'.
  const s = computeAttemptState(
    { ...base, listening_started_at: iso(0), stall_credit_seconds: 180 },
    EXAM,
    at(2700),
  )
  want(s.phase === 'listening', 'stall credit 180s → vẫn còn trong Listening', s.phase)
  want(s.secondsRemaining === 180, 'còn đúng 180s nhờ credit', String(s.secondsRemaining))
  want(
    s.listeningOffsetSeconds === 2700,
    'offset KHÔNG cộng credit (audio chỉ dài 2700s)',
    String(s.listeningOffsetSeconds),
  )
}
{
  const s = computeAttemptState({ ...base, listening_started_at: iso(0) }, EXAM, at(2699))
  want(s.phase === 'listening' && s.secondsRemaining === 1, 'biên: giây 2699 → còn 1s', `${s.phase}/${s.secondsRemaining}`)
}

// ── Listening → Reading ─────────────────────────────────────────────────────
console.log('\n══ chuyển sang Reading ══')
{
  const s = computeAttemptState({ ...base, listening_started_at: iso(0) }, EXAM, at(2700))
  want(s.phase === 'reading', 'đúng giây 2700 → sang reading', s.phase)
  want(
    s.mustStampReadingStartAt === iso(2700),
    'phải đóng dấu reading_started_at = LÚC LISTENING HẾT, không phải now',
    String(s.mustStampReadingStartAt),
  )
}
{
  // Đóng tab 3 tiếng rồi mở lại: mốc vẫn neo vào lúc Listening kết thúc.
  const s = computeAttemptState({ ...base, listening_started_at: iso(0) }, EXAM, at(3600 * 3))
  want(
    s.mustStampReadingStartAt === iso(2700),
    'đóng tab 3 tiếng → mốc vẫn là 2700s, không được tặng thêm giờ',
    String(s.mustStampReadingStartAt),
  )
}
{
  const s = computeAttemptState(
    { ...base, listening_started_at: iso(0), reading_started_at: iso(2700) },
    EXAM,
    at(2700),
  )
  want(s.phase === 'reading', 'đã đóng dấu → reading', s.phase)
  want(s.secondsRemaining === 4500, 'Reading còn đủ 4500s', String(s.secondsRemaining))
  want(s.listeningOffsetSeconds === null, 'sang Reading thì không còn offset audio')
  want(s.mustStampReadingStartAt === null, 'không đóng dấu lại')
}

// ── Reading hết giờ ─────────────────────────────────────────────────────────
console.log('\n══ hết giờ Reading ══')
{
  const s = computeAttemptState(
    { ...base, listening_started_at: iso(0), reading_started_at: iso(2700) },
    EXAM,
    at(2700 + 4500),
  )
  want(s.phase === 'time_up', 'đúng giây hết → time_up', s.phase)
  want(s.secondsRemaining === 0, 'còn 0s', String(s.secondsRemaining))
}
{
  const s = computeAttemptState(
    { ...base, listening_started_at: iso(0), reading_started_at: iso(2700) },
    EXAM,
    at(2700 + 4499),
  )
  want(s.phase === 'reading' && s.secondsRemaining === 1, 'biên: còn 1s → vẫn reading', `${s.phase}/${s.secondsRemaining}`)
}

// ── Reading-only (đề chưa có audio) ─────────────────────────────────────────
console.log('\n══ đề Reading-only ══')
{
  const s = computeAttemptState({ ...base, reading_started_at: iso(0) }, EXAM, at(60))
  want(s.phase === 'reading', 'chỉ có reading_started_at → reading', s.phase)
  want(s.listeningDeadline === null, 'không có listeningDeadline')
  want(s.secondsRemaining === 4440, 'còn 4440s', String(s.secondsRemaining))
}

console.log(failed ? `\n✗ ${failed} phép thử FAIL\n` : '\n✓ toàn bộ phép thử attempt-state đúng\n')
process.exit(failed ? 1 : 0)
