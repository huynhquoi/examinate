import {
  addDays, dayTitle, initialDay, isoWeekday, monthGrid, monthLabel, nextDay, sessionCounts, sessionKind, sessionLabel,
  sessionsByDay, shiftMonth, slotsLabel, type ScheduleSession,
} from '../src/features/teacher/schedule/schedule-month.ts'
import { sessionPhase, teachingLabel, timeRange, vnToday } from '../src/features/teacher/schedule/teaching-day.ts'
import { makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const want = h.want

const session = (over: Partial<ScheduleSession>): ScheduleSession => ({
  id: 'a', source: 'schedule', status: 'scheduled', duration_minutes: 90, date: '2027-01-05', time: '19:00',
  original_date: '2027-01-05', original_time: '19:00', past: false, moved: false, marked: false, reason: null, note: null,
  markable: false, unmarked: false, present: 0, absent: 0, ...over,
})

console.log('══ lưới tháng ══')
{
  for (const month of ['2027-01', '2027-02', '2027-08', '2028-02', '2026-12']) {
    const weeks = monthGrid(month)
    const days = weeks.flat()
    const inMonth = days.filter((day) => day.startsWith(month))
    want(weeks.every((week) => week.length === 7 && isoWeekday(week[0]) === 1), `${month}: tuần nào cũng 7 ngày, bắt đầu thứ hai`)
    want(days.every((day, i) => i === 0 || day === addDays(days[i - 1], 1)), `${month}: ngày liên tục`)
    want(weeks[0].some((d) => d.startsWith(month)) && weeks[weeks.length - 1].some((d) => d.startsWith(month)), `${month}: không có tuần thừa`)
    want(inMonth.length === new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate(), `${month}: đủ ngày trong tháng`)
  }
  want(monthGrid('2027-02').length === 4, 'tháng 2/2027 vừa đúng 4 tuần')
  want(monthGrid('2027-08').length === 6, 'tháng 8/2027 cần 6 tuần')
}

console.log('\n══ chuyển tháng, thứ ══')
{
  want(shiftMonth('2026-12', 1) === '2027-01' && shiftMonth('2027-01', -1) === '2026-12', 'qua năm mới đúng')
  want(monthLabel('2027-01') === 'Tháng 1, 2027', 'nhãn tháng')
  want(isoWeekday('2027-01-03') === 7 && isoWeekday('2027-01-04') === 1, 'chủ nhật là 7, thứ hai là 1')
  want(dayTitle('2027-01-05') === 'Thứ ba, 05/01/2027', 'tên ngày đầy đủ', dayTitle('2027-01-05'))
}

console.log('\n══ phím ══')
{
  want(nextDay('ArrowRight', '2026-12-31') === '2027-01-01' && nextDay('ArrowLeft', '2027-01-01') === '2026-12-31', 'trái, phải qua tháng')
  want(nextDay('ArrowDown', '2027-01-28') === '2027-02-04' && nextDay('ArrowUp', '2027-01-05') === '2026-12-29', 'lên, xuống đúng một tuần')
  want(nextDay('Home', '2027-01-03') === '2026-12-28' && nextDay('End', '2027-01-04') === '2027-01-10', 'Home là thứ hai, End là chủ nhật')
  want(nextDay('Home', '2027-01-04') === '2027-01-04' && nextDay('End', '2027-01-10') === '2027-01-10', 'Home/End ở mép thì đứng yên')
  want(nextDay('PageDown', '2027-01-31') === '2027-02-28' && nextDay('PageUp', '2027-03-31') === '2027-02-28', 'sang tháng ngắn hơn thì về ngày cuối')
  want(nextDay('PageDown', '2027-01-15') === '2027-02-15', 'sang tháng giữ số ngày')
  want(nextDay('a', '2027-01-15') === null && nextDay('Tab', '2027-01-15') === null, 'phím khác bỏ qua')
}

console.log('\n══ ngày mở đầu ══')
{
  const sessions = [session({ date: '2027-03-01' }), session({ date: '2027-01-05' })]
  want(initialDay({ today: '2026-12-30', sessions }) === '2027-01-05', 'chưa khai giảng thì mở buổi đầu')
  want(initialDay({ today: '2027-02-10', sessions }) === '2027-02-10', 'đang học thì mở hôm nay')
  want(initialDay({ today: '2027-06-10', sessions }) === '2027-03-01', 'học xong thì mở buổi cuối')
  want(initialDay({ today: '2027-06-10', sessions: [] }) === '2027-06-10', 'chưa có buổi thì mở hôm nay')
}

console.log('\n══ nhãn buổi ══')
{
  want(sessionKind(session({ status: 'cancelled', moved: true, source: 'added', past: true })) === 'cancelled', 'huỷ thắng mọi nhãn khác')
  want(sessionKind(session({ moved: true, source: 'added' })) === 'moved', 'dời thắng buổi thêm')
  want(sessionKind(session({ source: 'added' })) === 'added', 'buổi thêm')
  want(sessionKind(session({ past: true })) === 'past' && sessionKind(session({})) === 'upcoming', 'đã qua, sắp tới')
  want(sessionLabel(session({ moved: true, past: true })) === '19:00, 90 phút, Đã dời, Đã qua', 'buổi dời vẫn nói đã qua')
  want(sessionLabel(session({ status: 'cancelled', past: true })) === '19:00, 90 phút, Đã huỷ', 'buổi huỷ không nói đã qua')
}

console.log('\n══ số đếm, gom ngày, dòng lịch ══')
{
  const { held, remaining } = sessionCounts([session({ past: true }), session({ past: true, status: 'cancelled' }), session({}), session({ source: 'added' })])
  want(held === 1 && remaining === 2, 'buổi huỷ không tính vào đã qua hay còn lại')
  const day = sessionsByDay([session({ id: 'b', time: '20:00' }), session({ id: 'a', time: '08:00' }), session({ id: 'c', date: '2027-01-07' })])
  want(day.get('2027-01-05')?.map(({ id }) => id).join() === 'a,b' && day.get('2027-01-07')?.length === 1, 'một ngày nhiều buổi xếp theo giờ')
  const slot = (weekday: number, starts_at = '19:00') => ({ weekday, starts_at, duration_minutes: 90 })
  want(slotsLabel([slot(6), slot(2), slot(4)]) === 'T3, T5, T7 lúc 19:00, 90 phút', 'cùng giờ gom một nhóm')
  want(slotsLabel([slot(7, '09:00'), slot(2)]) === 'T3 lúc 19:00, 90 phút · CN lúc 09:00, 90 phút', 'khác giờ tách nhóm')
}

console.log('\n══ lịch dạy chung ══')
{
  want(vnToday(Date.parse('2027-01-04T16:59:00Z')) === '2027-01-04' && vnToday(Date.parse('2027-01-04T17:00:00Z')) === '2027-01-05', 'hôm nay đổi đúng nửa đêm giờ VN')
  want(timeRange(session({})) === '19:00–20:30', 'giờ bắt đầu và kết thúc', timeRange(session({})))
  want(timeRange(session({ time: '23:30' })) === '23:30–01:00', 'buổi qua nửa đêm')
  const at = (iso: string) => sessionPhase(session({}), Date.parse(iso))
  want(at('2027-01-05T18:59:59+07:00') === 'upcoming' && at('2027-01-05T19:00:00+07:00') === 'ongoing', 'đúng giờ học thì thành Đang dạy')
  want(at('2027-01-05T20:29:59+07:00') === 'ongoing' && at('2027-01-05T20:30:00+07:00') === 'past', 'hết giờ thì thành Đã qua')
  want(sessionPhase(session({ status: 'cancelled' }), 0) === 'cancelled', 'buổi huỷ luôn là Đã huỷ')
  const of = (class_id: string, status: 'scheduled' | 'cancelled' = 'scheduled') => ({ class_id, status })
  want(teachingLabel([of('a'), of('a'), of('b'), of('c', 'cancelled')]) === '2 lớp · 3 buổi', 'đếm lớp không trùng, bỏ buổi huỷ')
  want(teachingLabel([of('a', 'cancelled')]) === null && teachingLabel([]) === null, 'chỉ có buổi huỷ thì không đếm')
}

process.exit(h.summary('schedule-month đúng — lưới tháng, phím, nhãn buổi, số đếm'))
