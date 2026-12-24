import { feedDateTime, feedIsComplete, feedHref, feedResultText, buildFeed, feedStats, filterFeed, groupByDay } from '../src/features/practice/history-feed.ts'
import {
  applyFilters, DEFAULT_FILTERS, feedAccuracy, feedStatus, feedType, formatDuration, groupByDaySaigon, inTimeWindow, scopeText,
} from '../src/features/practice/history-page-logic.ts'
import type { PracticeAttemptRow, StudySessionRow } from '../src/features/practice/practice-history-types.ts'
import { makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const want = h.want

const attempt = (o: Partial<PracticeAttemptRow>): PracticeAttemptRow => ({
  attempt_id: 'a1', exam_id: 'e1', exam_title: 'E1', scope: 'full', parts: null,
  started_at: '2026-12-20T08:00:00', submitted_at: '2026-12-20T09:00:00',
  raw_correct: 100, raw_total: 200, total_score: 785, ...o,
})
const session = (o: Partial<StudySessionRow>): StudySessionRow => ({
  session_id: 's1', exam_id: 'e1', exam_title: 'E1', parts: [1], total_count: 6, done_count: 1, correct_count: 1,
  created_at: '2026-12-21T08:00:00', last_activity_at: '2026-12-21T08:30:00', closed_at: null, ...o,
})

console.log('══ gộp + sắp ══')
{
  const feed = buildFeed(
    [attempt({}), attempt({ attempt_id: 'a2', submitted_at: null })],
    [session({}), session({ session_id: 's2', last_activity_at: '2026-12-19T10:00:00' })],
  )
  want(feed.length === 3, 'lượt chưa nộp không vào danh sách', `got ${feed.length}`)
  want(feed.map((i) => i.key).join() === 's-s1,t-a1,s-s2', 'sắp theo thời điểm giảm dần', feed.map((i) => i.key).join())
}

console.log('══ lọc mode ══')
{
  const feed = buildFeed([attempt({})], [session({})])
  want(filterFeed(feed, 'all').length === 2, 'all giữ cả hai')
  want(filterFeed(feed, 'test').every((i) => i.mode === 'test') && filterFeed(feed, 'test').length === 1, 'test chỉ Thi thử')
  want(filterFeed(feed, 'study').every((i) => i.mode === 'study') && filterFeed(feed, 'study').length === 1, 'study chỉ Luyện tập')
}

console.log('══ nhóm ngày quanh nửa đêm ══')
{
  const now = new Date(2026, 11, 24, 0, 5)
  const feed = buildFeed(
    [
      attempt({ attempt_id: 'x1', submitted_at: new Date(2026, 11, 24, 0, 1).toISOString() }),
      attempt({ attempt_id: 'x2', submitted_at: new Date(2026, 11, 23, 23, 59).toISOString() }),
      attempt({ attempt_id: 'x3', submitted_at: new Date(2026, 11, 23, 0, 0).toISOString() }),
      attempt({ attempt_id: 'x4', submitted_at: new Date(2026, 11, 20, 12, 0).toISOString() }),
    ],
    [],
  )
  const groups = groupByDay(feed, now)
  want(groups.map((g) => g.label).join('|') === 'Hôm nay|Hôm qua|20/12', 'nhãn nhóm', groups.map((g) => g.label).join('|'))
  want(groups[0].label === 'Hôm nay' && groups[0].items.length === 1, '00:01 là Hôm nay')
  want(groups[1].label === 'Hôm qua' && groups[1].items.length === 2, '23:59 và 00:00 cùng Hôm qua')
  want(groups[2].label === '20/12', 'ngày cũ dạng dd/MM')
}

console.log('══ 3 số ══')
{
  const s = feedStats(
    [
      attempt({ total_score: 700 }),
      attempt({ attempt_id: 'a2', total_score: 850 }),
      attempt({ attempt_id: 'a3', scope: 'part', parts: [5], total_score: null }),
      attempt({ attempt_id: 'a4', submitted_at: null }),
    ],
    [session({}), session({ session_id: 's2', done_count: 6 }), session({ session_id: 's3', closed_at: '2026-12-22T00:00:00' })],
  )
  want(s.open === 2, 'Đang dở = phiên mở + lượt thi chưa nộp', `got ${s.open}`)
  want(s.testCount === 3, 'Lượt thi thử = lượt đã nộp, không tính Luyện tập', `got ${s.testCount}`)
  want(s.bestScore === 850, 'Điểm cao nhất = max lượt full', `got ${s.bestScore}`)
  const none = feedStats([attempt({ scope: 'part', parts: [5], total_score: null })], [session({ done_count: 6 })])
  want(none.bestScore === null, 'không có lượt full → null ("-")')
  const onlyStudy = feedStats([], [session({})])
  want(onlyStudy.testCount === 0 && onlyStudy.bestScore === null, 'Luyện tập không vào lượt/điểm cao')
}

console.log('══ link + văn bản ══')
{
  const [open, done, closed, test] = buildFeed(
    [attempt({ submitted_at: '2026-12-10T09:00:00' })],
    [
      session({ parts: [1, 2], last_activity_at: '2026-12-24T09:00:00' }),
      session({ session_id: 'd', done_count: 6, last_activity_at: '2026-12-23T09:00:00' }),
      session({ session_id: 'c', closed_at: '2026-12-22T00:00:00', last_activity_at: '2026-12-22T09:00:00' }),
    ],
  )
  want(feedHref(open) === '/practice/e1/study?parts=1,2', 'phiên dở → Tiếp tục study')
  want(feedHref(done) === '/practice/e1' && !done.open, 'phiên làm hết → trang đề')
  want(feedHref(closed) === '/practice/e1' && !closed.open, 'phiên đã đóng không Tiếp tục')
  want(feedHref(test) === '/history/a1', 'Thi thử → /history/:id')
  want(feedResultText(test.latest) === '785/990', 'text full', feedResultText(test.latest))
  want(feedResultText(open.latest) === '1/6 câu', 'text study', feedResultText(open.latest))
}

console.log('══ hàng lịch sử gần đây ══')
{
  const [study, full] = buildFeed([attempt({})], [session({ done_count: 6 })])
  const [partial] = buildFeed([], [session({})])
  want(feedIsComplete(full) || feedIsComplete(study), 'lượt đã nộp hoặc phiên đủ câu → dấu tích')
  want(!feedIsComplete(partial), 'phiên chưa hết câu → vòng tiến độ')
  want(feedDateTime('2026-12-08T10:48:00') === '08/12 · 10:48', 'ngày giờ dd/MM · HH:mm', feedDateTime('2026-12-08T10:48:00'))
}

console.log('══ trang Lịch sử: loại + trạng thái ══')
{
  const [full, listen, read, mixed, mixed2] = buildFeed(
    [attempt({ submitted_at: '2026-12-10T09:00:00' })],
    [
      session({ parts: [1, 2, 3, 4], last_activity_at: '2026-12-09T00:00:00' }),
      session({ session_id: 'r', parts: [5, 6, 7], last_activity_at: '2026-12-08T00:00:00' }),
      session({ session_id: 'm', parts: [2, 5], last_activity_at: '2026-12-07T00:00:00' }),
      session({ session_id: 'm2', parts: [4, 5], last_activity_at: '2026-12-06T00:00:00' }),
    ],
  )
  want(feedType(full) === 'full' && feedType(listen) === 'listening' && feedType(read) === 'reading', 'Toàn đề/Nghe/Đọc')
  want(feedType(mixed) === 'mixed' && feedType(mixed2) === 'mixed', 'lẫn Part → mixed')
  want(applyFilters([full, listen, read, mixed], { ...DEFAULT_FILTERS, type: 'listening' }, new Date('2026-12-24T00:00:00Z')).length === 1, 'lọc Nghe loại mixed')
  want(applyFilters([full, listen, read, mixed], DEFAULT_FILTERS, new Date()).length === 4, 'Tất cả giữ mixed')
  want(scopeText(full) === 'Toàn đề (200 câu)', 'scope full', scopeText(full))
  want(scopeText(listen) === 'Nghe Part 1–4' && scopeText(read) === 'Đọc Part 5–7' && scopeText(mixed) === 'Part 2, 5', 'scope text')
  const [open, done, closed, test] = buildFeed(
    [attempt({ submitted_at: '2026-12-10T09:00:00' })],
    [
      session({ last_activity_at: '2026-12-24T09:00:00' }),
      session({ session_id: 'd', done_count: 6, last_activity_at: '2026-12-23T09:00:00' }),
      session({ session_id: 'c', closed_at: '2026-12-22T00:00:00', last_activity_at: '2026-12-22T09:00:00' }),
    ],
  )
  want(feedStatus(open) === 'doing' && feedStatus(done) === 'done' && feedStatus(closed) === 'incomplete' && feedStatus(test) === 'done', 'trạng thái')
  want(applyFilters([open, done, closed, test], { ...DEFAULT_FILTERS, status: 'incomplete' }, new Date()).length === 1, 'lọc Chưa hoàn thành')
  want(applyFilters([open, done, closed, test], { ...DEFAULT_FILTERS, query: ' e1 ' }, new Date()).length === 4, 'tìm theo tên không phân biệt hoa thường')
  want(applyFilters([open], { ...DEFAULT_FILTERS, query: 'zzz' }, new Date()).length === 0, 'tìm không khớp')
}

console.log('══ trang Lịch sử: mốc ngày Asia/Saigon ══')
{
  // 2026-12-24 00:30 Saigon = 2026-12-23T17:30Z
  const now = new Date('2026-12-23T17:30:00Z')
  want(inTimeWindow('2026-12-23T17:00:00Z', 'today', now), '00:00 Saigon vẫn là Hôm nay')
  want(!inTimeWindow('2026-12-23T16:59:00Z', 'today', now), '23:59 Saigon hôm trước không phải Hôm nay')
  want(inTimeWindow('2026-12-17T17:00:00Z', '7d', now), 'ngày thứ 7 nằm trong 7 ngày qua')
  want(!inTimeWindow('2026-12-17T16:59:00Z', '7d', now), 'ngày thứ 8 ra ngoài')
  want(inTimeWindow('2026-11-25T00:00:00Z', '30d', now) && !inTimeWindow('2026-11-24T00:00:00Z', '30d', now), 'mốc 30 ngày')
  const items = buildFeed(
    [
      attempt({ attempt_id: 'g1', submitted_at: '2026-12-23T17:10:00Z' }),
      attempt({ attempt_id: 'g2', submitted_at: '2026-12-23T16:50:00Z' }),
      attempt({ attempt_id: 'g3', submitted_at: '2026-12-22T05:00:00Z' }),
      attempt({ attempt_id: 'g4', submitted_at: '2026-12-10T05:00:00Z' }),
    ],
    [],
  )
  const labels = groupByDaySaigon(items, now).map((g) => g.label).join('|')
  want(labels === '24/12/2026 (Hôm nay)|23/12/2026 (Hôm qua)|22/12/2026|10/12/2026', 'nhãn nhóm ngày', labels)
  want(groupByDaySaigon(items, now)[1].items.length === 1, 'chia nhóm đúng ranh giới nửa đêm Saigon')
}

console.log('══ trang Lịch sử: độ chính xác + thời lượng ══')
{
  const [studyZero, studyHalf, test, testZero] = buildFeed(
    [attempt({ scope: 'part', parts: [1], raw_correct: 5, raw_total: 6, submitted_at: '2026-12-10T09:00:00', duration_seconds: 648 }),
     attempt({ attempt_id: 'z', scope: 'part', parts: [1], raw_correct: 0, raw_total: 0, submitted_at: '2026-12-09T09:00:00' })],
    [session({ done_count: 0, correct_count: 0, last_activity_at: '2026-12-24T09:00:00' }),
     session({ session_id: 'h', done_count: 4, correct_count: 3, last_activity_at: '2026-12-23T09:00:00' })],
  )
  want(feedAccuracy(studyZero) === null, 'study done=0 → null')
  want(feedAccuracy(studyHalf) === 75, 'study correct/done', String(feedAccuracy(studyHalf)))
  want(feedAccuracy(test) === 83, 'test correct/total', String(feedAccuracy(test)))
  want(feedAccuracy(testZero) === null, 'test total=0 → null')
  want(test.durationSeconds === 648 && studyHalf.durationSeconds === null, 'thời lượng chỉ có ở lượt thi')
  want(formatDuration(648) === '10:48' && formatDuration(7200) === '2:00:00' && formatDuration(65) === '01:05', 'định dạng mm:ss / h:mm:ss')
}

process.exit(h.summary('history-feed'))
