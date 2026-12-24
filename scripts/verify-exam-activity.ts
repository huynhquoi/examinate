import { describeLatest, relativeDayLabel, summarizeExamActivity } from '../src/features/practice/exam-activity.ts'
import type { PracticeAttemptRow, StudySessionRow } from '../src/features/practice/practice-history-types.ts'
import { makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const want = h.want

const attempt = (o: Partial<PracticeAttemptRow>): PracticeAttemptRow => ({
  attempt_id: 'a', exam_id: 'e1', exam_title: 'E1', scope: 'full', parts: null,
  started_at: '2026-12-20T08:00:00', submitted_at: '2026-12-20T09:00:00',
  raw_correct: 100, raw_total: 200, total_score: 785, ...o,
})
const session = (o: Partial<StudySessionRow>): StudySessionRow => ({
  session_id: 's', exam_id: 'e1', exam_title: 'E1', parts: [1], total_count: 6, done_count: 1, correct_count: 1,
  created_at: '2026-12-21T08:00:00', last_activity_at: '2026-12-21T08:30:00', closed_at: null, ...o,
})
const one = (a: PracticeAttemptRow[], s: StudySessionRow[]) => summarizeExamActivity(a, s).get('e1')

console.log('══ trạng thái ══')
{
  want(one([], []) === undefined, 'không dữ liệu → không có hàng (card dùng mặc định Chưa làm)')
  const full = one([attempt({})], [])
  want(full?.status === 'done' && full.latest?.kind === 'full' && full.historyCount === 1, 'Thi thử full đã nộp → Đã xong')
  const open = one([], [session({})])
  want(open?.status === 'doing' && open.resumeParts?.join() === '1', 'phiên còn câu → Đang làm + Tiếp tục')
  const closed = one([], [session({ closed_at: '2026-12-21T09:00:00' })])
  want(closed?.status === 'done' && closed.resumeParts === null, 'phiên đã đóng → Đã xong, không Tiếp tục')
  const finished = one([], [session({ done_count: 6 })])
  want(finished?.status === 'done' && finished.resumeParts === null, 'phiên làm hết câu → không Tiếp tục')
  const unsubmitted = one([attempt({ submitted_at: null })], [])
  want(unsubmitted?.status === 'doing' && unsubmitted.resumeParts === null && unsubmitted.historyCount === 0,
    'lượt Thi thử chưa nộp → Đang làm, không Tiếp tục, không tính lịch sử')
}

console.log('══ hoạt động mới nhất ══')
{
  const newerStudy = one([attempt({})], [session({})])
  want(newerStudy?.latest?.kind === 'study', 'phiên mới hơn lượt nộp thì thắng')
  const newerAttempt = one([attempt({ submitted_at: '2026-12-22T09:00:00' })], [session({})])
  want(newerAttempt?.latest?.kind === 'full', 'lượt nộp mới hơn phiên thì thắng')
  want(newerAttempt?.historyCount === 2, 'historyCount = lượt nộp + phiên', String(newerAttempt?.historyCount))
  const part = one([attempt({ scope: 'part', parts: [5], raw_correct: 24, raw_total: 30, total_score: null })], [])
  want(part?.latest?.kind === 'part', 'Thi thử part → kind part')
  const twoOpen = one([], [
    session({ session_id: 'old', parts: [1], last_activity_at: '2026-12-20T08:00:00' }),
    session({ session_id: 'new', parts: [2, 3], last_activity_at: '2026-12-21T08:00:00', closed_at: '2026-12-21T09:00:00' }),
  ])
  want(twoOpen?.resumeParts === null, 'phiên MỚI NHẤT đã đóng → không Tiếp tục dù phiên cũ còn mở')
  want(twoOpen?.status === 'doing', 'vẫn Đang làm vì còn một phiên cũ mở')
}

console.log('══ mô tả ô hoạt động ══')
{
  const now = new Date('2026-12-21T12:00:00')
  const study = describeLatest({ kind: 'study', parts: [1], done: 1, total: 6, at: '2026-12-21T08:30:00' }, now)
  want(study.ringLabel === '17%' && study.line1 === 'Luyện tập · Part 1' && study.line2 === '1/6 câu · Hôm nay', 'Luyện tập', JSON.stringify(study))
  const full = describeLatest({ kind: 'full', score: 785, correct: 150, total: 200, at: '2026-12-20T20:00:00' }, now)
  want(full.ringLabel === '785' && full.line2 === '785/990 · Hôm qua', 'Thi thử full', JSON.stringify(full))
  const part = describeLatest({ kind: 'part', parts: [5], correct: 24, total: 30, at: '2026-12-05T10:00:00' }, now)
  want(part.line1 === 'Thi thử · Part 5' && part.line2 === '24/30 câu đúng · 05/12', 'Thi thử part', JSON.stringify(part))
  want(describeLatest({ kind: 'study', parts: [1], done: 0, total: 0, at: '2026-12-21T08:30:00' }, now).fraction === 0, 'total 0 không chia cho 0')
}

console.log('══ nhãn ngày quanh nửa đêm ══')
{
  const now = new Date('2026-12-21T00:05:00')
  want(relativeDayLabel('2026-12-20T23:55:00', now) === 'Hôm qua', '23:55 hôm trước → Hôm qua (chỉ cách 10 phút)')
  want(relativeDayLabel('2026-12-21T00:01:00', now) === 'Hôm nay', '00:01 → Hôm nay')
  want(relativeDayLabel('2026-12-19T23:59:00', now) === '19/12', '2 ngày trước → dd/MM')
  want(relativeDayLabel('2026-12-21T09:00:00', new Date('2026-12-21T00:05:00')) === 'Hôm nay', 'giờ tương lai (lệch đồng hồ) → Hôm nay')
}

process.exit(h.summary('verify-exam-activity xanh'))
