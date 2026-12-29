import { calendarRows, cellDetail, cellLabel, levelOf, monthLabels, nextIndex, weekdayLabel, type CalendarDay } from '../src/features/teacher/student-detail/calendar-weeks.ts'
import { makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const want = h.want

const DAY_MS = 86_400_000
const LAST = Date.parse('2026-12-29T00:00:00Z')
const days: CalendarDay[] = Array.from({ length: 84 }, (_, i) => ({
  day: new Date(LAST - (83 - i) * DAY_MS).toISOString().slice(0, 10),
  exam: 0, study: 0, dictation: 0, vocab: 0,
}))

console.log('══ xếp ô ══')
{
  const rows = calendarRows(days)
  want(rows.length === 7 && rows.every((r) => r.length === 12), '84 ngày → 7 hàng × 12 tuần')
  want(rows[6][11].day.day === '2026-12-29', 'hôm nay nằm ở ô cuối góc phải')
  want(rows.every((r) => new Set(r.map(({ day }) => weekdayLabel(day.day))).size === 1), 'mỗi hàng đúng một thứ')
  want(weekdayLabel('2026-12-27') === 'CN' && weekdayLabel('2026-12-29') === 'T3', 'thứ đúng với ngày')
}

console.log('\n══ nhãn tháng ══')
{
  const labels = monthLabels(days)
  want(labels.length === 12 && labels[0] === 'T10', '12 nhãn, tuần đầu luôn có tháng')
  want(labels.filter(Boolean).join() === 'T10,T11,T12', 'mỗi tháng chỉ hiện một lần', labels.join())
}

console.log('\n══ mức màu ══')
want([0, 1, 2, 3, 4, 5, 40].map(levelOf).join() === '0,1,2,3,3,4,4', 'ngưỡng 0 / 1 / 2 / 3–4 / từ 5')
want(cellLabel(days[0]).endsWith('không có việc nào') && cellDetail(days[0]) === '', 'ngày trống có câu riêng, không có chi tiết')
want(cellLabel({ ...days[0], exam: 2, vocab: 1 }).endsWith('3 việc') && cellDetail({ ...days[0], exam: 2, vocab: 1 }) === 'Thi thử 2 · Flashcard 1', 'ngày có việc ghi tổng và từng loại')

console.log('\n══ phím ══')
{
  const go = (key: string, from: number) => nextIndex(key, from, 84)
  want([go('ArrowUp', 40), go('ArrowDown', 40), go('ArrowLeft', 40), go('ArrowRight', 40)].join() === '39,41,33,47', 'bốn phím mũi tên')
  want(go('Home', 40) === 5 && go('End', 40) === 82, 'Home/End về đầu và cuối đúng hàng đang đứng')
  want(go('ArrowRight', 80) === 80 && go('ArrowLeft', 3) === 3 && go('ArrowDown', 83) === 83 && go('ArrowUp', 0) === 0, 'ra ngoài lưới → đứng yên')
  want(go('a', 40) === null, 'phím khác → bỏ qua')
}

process.exit(h.summary('calendar-weeks đúng — xếp ô, tháng, mức màu, phím'))
