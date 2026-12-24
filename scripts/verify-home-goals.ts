import { formatStudyTime, goalRows, goalsDoneCount, periodFraction, periodRows, quickTargets, suggestStudyExam } from '../src/features/home/home-goals.ts'
import type { HomeShelf } from '../src/features/home/home-types.ts'
import type { StudySessionRow } from '../src/features/practice/practice-history-types.ts'
import { makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const want = h.want

const exam = (id: string, hasListening = true) => ({ id, title: id, tags: [], parts: [1, 5], hasListening, questionCount: 10 })
const shelf = (tag: boolean, exams: ReturnType<typeof exam>[]): HomeShelf => ({
  tag: tag ? { id: 't', name: 'ETS' } : null,
  total: exams.length,
  exams,
})
const session = (o: Partial<StudySessionRow>): StudySessionRow => ({
  session_id: 's', exam_id: 'e1', exam_title: 'E1', parts: [1], total_count: 6, done_count: 1, correct_count: 1,
  created_at: '2026-12-21T08:00:00', last_activity_at: '2026-12-21T08:30:00', closed_at: null, ...o,
})

console.log('══ mục tiêu ngày ══')
{
  const rows = goalRows({ reading: 12, listening: 30, vocab: 0, dictation: 5 })
  want(rows.map((r) => r.target).join() === '30,30,20,3', 'bốn mục tiêu cố định 30/30/20/3')
  want(rows[0].remaining === 18 && !rows[0].done, 'Đọc 12/30 → còn 18')
  want(rows[1].remaining === 0 && rows[1].done, 'Nghe 30/30 → đạt mục tiêu')
  want(rows[3].remaining === 0 && rows[3].done, 'vượt mục tiêu (5/3) → còn 0, đạt')
}

console.log('\n══ tiến độ theo kỳ ══')
{
  const stats = { seconds: 0, reading: 30, listening: 15, vocabReviews: 20, dictationGroups: 0 }
  const today = periodRows(stats, 'today')
  want(today.map((r) => r.periodTarget).join() === '30,30,20,3', 'Hôm nay: đích ×1')
  want(periodRows(stats, 'd7')[0].periodTarget === 210 && periodRows(stats, 'd30')[2].periodTarget === 600, '7 ngày ×7, 30 ngày ×30')
  want(today[0].done && !today[1].done && today[2].done, 'đạt khi value ≥ đích kỳ')
  want(Math.abs((periodFraction(today) ?? -1) - (1 + 0.5 + 1 + 0) / 4) < 1e-9, 'vòng = trung bình 4 tỉ lệ')
  const over = periodRows({ ...stats, reading: 999 }, 'today')
  want(over[0].fraction === 1, 'tỉ lệ kẹp tối đa 1')
  const all = periodRows(stats, 'all')
  want(all.every((r) => r.periodTarget === null && !r.done) && periodFraction(all) === null, 'Tất cả: không đích, không vòng')
  want(goalsDoneCount(goalRows({ reading: 30, listening: 1, vocab: 20, dictation: 0 })) === 2, 'đếm mục tiêu hoàn thành')
}

console.log('\n══ định dạng thời gian ══')
{
  want(formatStudyTime(4800) === '1g 20p', '4800s → 1g 20p')
  want(formatStudyTime(3600) === '1g 0p', '3600s → 1g 0p')
  want(formatStudyTime(540) === '9 phút', '540s → 9 phút')
  want(formatStudyTime(0) === '0 phút' && formatStudyTime(30) === '<1 phút', '0 → 0 phút, 30s → <1 phút')
}

console.log('\n══ đề gợi ý ══')
{
  const shelves = [shelf(true, [exam('tagged')]), shelf(false, [exam('mute', false), exam('latest')])]
  want(suggestStudyExam('listening', [], shelves) === 'latest', 'không phiên dở: đề hasListening đầu kệ Đề mới nhất')
  want(suggestStudyExam('reading', [], shelves) === 'mute', 'Đọc: đề đầu kệ Đề mới nhất (không cần Nghe)')
  const sessions = [
    session({ exam_id: 'old', parts: [5], last_activity_at: '2026-12-20T08:00:00' }),
    session({ exam_id: 'new', parts: [5, 6], last_activity_at: '2026-12-22T08:00:00' }),
    session({ exam_id: 'listen', parts: [2], last_activity_at: '2026-12-23T08:00:00' }),
    session({ exam_id: 'closed', parts: [5], last_activity_at: '2026-12-24T08:00:00', closed_at: '2026-12-24T09:00:00' }),
    session({ exam_id: 'finished', parts: [5], last_activity_at: '2026-12-24T08:00:00', done_count: 6 }),
  ]
  want(suggestStudyExam('reading', sessions, shelves) === 'new', 'Đọc: phiên dở mới nhất giao Part 5-7, bỏ phiên đóng/đã xong')
  want(suggestStudyExam('listening', sessions, shelves) === 'listen', 'Nghe: phiên dở mới nhất giao Part 1-4')
  want(suggestStudyExam('listening', [], []) === null, 'không có đề → null')
  const t = quickTargets([], [])
  want(t.listening === '/practice' && t.reading === '/practice', 'không có đề → ô Nghe/Đọc về /practice')
  const u = quickTargets(sessions, shelves)
  want(u.listening === '/practice/listen/study?parts=1,2,3,4' && u.reading === '/practice/new/study?parts=5,6,7',
    'link study theo Part 1,2,3,4 / 5,6,7')
}

process.exit(h.summary('home-goals đúng — mục tiêu, kỳ, giờ học, đề gợi ý'))
