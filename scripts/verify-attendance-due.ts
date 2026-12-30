import {
  currentDue,
  isAnsweringPath,
  nextWait,
  parseSnoozes,
  SNOOZE_MS,
  type DueSession,
} from '../src/features/attendance/attendance-due.ts'
import { countLabel, firstError, toDraft, toEntries, type RosterStudent } from '../src/features/attendance/attendance-draft.ts'
import { makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const MINUTE = 60_000
const T0 = Date.parse('2027-01-05T12:00:00Z')

const session = (id: string, start: number, minutes: number, class_name = id): DueSession => ({
  id,
  class_id: `class-${id}`,
  class_name,
  starts_at: new Date(T0 + start * MINUTE).toISOString(),
  ends_at: new Date(T0 + (start + minutes) * MINUTE).toISOString(),
  date: '2027-01-05',
  time: '19:00',
  duration_minutes: minutes,
})

const a = session('a', 0, 120)
const at = (minute: number, snoozes = {}, sessions = [a]) => currentDue(sessions, snoozes, T0 + minute * MINUTE)?.id ?? null

h.want(at(-0.1) === null, 'chưa tới giờ thì không hiện')
h.want(at(0) === 'a', 'đúng giờ bắt đầu thì hiện')
h.want(at(119.9) === 'a', 'còn trong giờ thì hiện')
h.want(at(120) === null, 'hết giờ thì không hiện')

const snoozed = { a: T0 + 10 * MINUTE }
h.want(at(9.9, snoozed) === null, 'đang "Để sau" thì không hiện')
h.want(at(10, snoozed) === 'a', 'hết 10 phút thì hiện lại')
const b = session('b', 0, 90, 'Lớp B')
const same = session('c', 0, 90, 'Lớp A')
h.want(at(1, {}, [b, same]) === 'c', 'hai lớp cùng giờ: theo tên lớp')
h.want(at(1, { c: T0 + 11 * MINUTE }, [b, same]) === 'b', 'lớp đầu "Để sau" thì tới lớp kế')
h.want(at(31, {}, [session('late', 30, 60), a]) === 'a', 'buổi bắt đầu trước hiện trước')

h.want(nextWait([a], {}, T0 - 5 * MINUTE) === 5 * MINUTE, 'hẹn tới giờ bắt đầu')
h.want(nextWait([a], snoozed, T0 + 4 * MINUTE) === 6 * MINUTE, 'hẹn tới lúc hết "Để sau"')
h.want(nextWait([a], {}, T0 + MINUTE) === null, 'đang diễn ra thì không cần hẹn')
h.want(nextWait([a], { a: T0 + 121 * MINUTE }, T0 + 115 * MINUTE) === null, 'hết "Để sau" sau khi tan học thì không hẹn')
h.want(nextWait([], {}, T0) === null, 'không có buổi thì không hẹn')

const read = (raw: string | null) => JSON.stringify(parseSnoozes(raw, T0))
h.want(read(null) === '{}' && read('hỏng') === '{}' && read('null') === '{}' && read('[1]') === '{}', 'dữ liệu máy trống hoặc hỏng thì bỏ qua')
h.want(read(JSON.stringify({ a: T0 + SNOOZE_MS })) === JSON.stringify({ a: T0 + SNOOZE_MS }), 'còn hạn thì giữ')
h.want(read(JSON.stringify({ a: T0 - 1, b: T0 + SNOOZE_MS + 1, c: 'x' })) === '{}', 'hết hạn, quá xa hoặc sai kiểu thì bỏ')

for (const path of ['/practice/1/do', '/practice/1/do/', '/dictation/1/2']) h.want(isAnsweringPath(path), `${path}: đang làm bài`)
for (const path of ['/', '/practice/1', '/practice/1/result', '/practice/1/study', '/dictation/1', '/dictation/1/2/result', '/dictation/history/9', '/classes/1'])
  h.want(!isAnsweringPath(path), `${path}: không phải đang làm bài`)

const student = (id: string, more: Partial<RosterStudent> = {}): RosterStudent => ({
  id, full_name: id, in_class: true, is_present: null, reason: null, note: null, ...more,
})
const roster = [student('x'), student('y')]
const fresh = toDraft({ marked_at: null, students: roster })
h.want(countLabel(fresh) === 'Có mặt 2 · Nghỉ 0', 'buổi chưa điểm danh: mọi em có mặt')
h.want(toDraft({ marked_at: 'x', students: roster }).x.status === 'skipped', 'buổi đã điểm danh: em không có dòng là không tính')
h.want(toDraft({ marked_at: 'x', students: [student('x', { is_present: false, reason: 'sick' })] }).x.reason === 'sick', 'mở lại thấy lý do cũ')
h.want(firstError(roster, fresh) === null, 'có mặt hết thì không lỗi')
const row = (status: 'present' | 'absent' | 'skipped', reason = '', note = '') => ({ status, reason, note })
h.want(firstError(roster, { x: row('present'), y: row('absent') })?.studentId === 'y', 'nghỉ thiếu lý do: chỉ đúng em')
h.want(firstError(roster, { x: row('absent', 'other', '  '), y: row('present') })?.field === 'note', '"Khác" cần ghi rõ')
const entries = toEntries(roster, { x: row('present', 'sick', 'cũ'), y: row('absent', 'busy', ' việc nhà ') })
h.want(entries[0].reason === null && entries[0].note === null, 'đổi lại Có mặt thì không gửi lý do')
h.want(entries[1].note === 'việc nhà', 'ghi chú được cắt khoảng trắng')
h.want(toEntries(roster, { x: row('skipped'), y: row('present') }).length === 1, 'không tính thì không gửi dòng')

process.exit(h.summary('attendance-due'))
