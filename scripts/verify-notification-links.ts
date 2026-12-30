import { notificationPath, type AppNotification } from '../src/features/notifications/notification-link.ts'
import { notificationDetail, notificationTitle } from '../src/features/notifications/notification-text.ts'
import { assignmentPath } from '../src/lib/assignment-path.ts'
import { makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const want = h.want

const base: AppNotification = {
  id: 'n1', kind: 'assigned', created_at: '2026-12-30T01:00:00Z', read_at: null, done_count: null, total_count: null,
  assignment_id: 'as1', class_id: 'c1', class_name: 'Lớp A', target_kind: 'exam', target_id: 'e1', target_name: 'Đề 1',
  parts: null, new_words: null, due_at: '2026-12-31T01:00:00Z',
}
const book: AppNotification = { ...base, target_kind: 'vocab_book', target_id: 'b1', new_words: 20 }
const NOW = Date.parse('2026-12-30T02:00:00Z')

console.log('\n══ Đường dẫn ══')
{
  const partPath = '/practice/e1/setup?parts=3,4'
  want(notificationPath(base, 'student') === '/practice/e1', 'cả đề → trang đề')
  const part = decodeURIComponent(notificationPath({ ...base, parts: [3, 4] }, 'student'))
  want(part === partPath, 'theo Part → trang chuẩn bị, chọn sẵn Part', part)
  want(notificationPath(book, 'student') === '/vocab/books/b1', 'sổ từ → trang sổ')
  for (const kind of ['assigned', 'due_changed', 'due_soon'] as const) {
    for (const n of [base, { ...base, parts: [1] }, book]) {
      want(!notificationPath({ ...n, kind }, 'student').includes('/do'), `${kind}: không bao giờ mở thẳng trang làm bài`)
    }
    want(
      notificationPath({ ...base, kind, parts: [3, 4] }, 'student') === assignmentPath({ kind: 'exam', targetId: 'e1', parts: [3, 4] }),
      `${kind}: cùng đường với thẻ bài giao ở trang chủ`,
    )
  }
  for (const kind of ['submitted', 'closed'] as const) {
    want(notificationPath({ ...base, kind }, 'teacher') === '/classes/c1/assignments/as1', `${kind}: giáo viên → trang kết quả`)
    want(notificationPath({ ...book, kind }, 'admin') === '/admin/classes/c1/assignments/as1', `${kind}: admin → trang kết quả trong /admin`)
  }
}

console.log('\n══ Câu chữ ══')
{
  const counts = { done_count: 3, total_count: 20 }
  want(notificationTitle({ ...base, kind: 'submitted', ...counts }, NOW) === '3/20 học viên đã làm xong', 'đã nộp: kèm số')
  want(notificationTitle({ ...base, kind: 'closed', ...counts }, NOW).includes('3/20'), 'hết hạn: kèm số')
  want(notificationTitle({ ...base, kind: 'due_soon' }, NOW).includes('sắp hết hạn'), 'còn hạn: sắp hết hạn')
  want(notificationTitle({ ...base, kind: 'due_soon' }, Date.parse(base.due_at) + 1).includes('quá hạn'), 'đọc muộn: không nói còn hạn')
  want(notificationDetail({ ...base, kind: 'closed' }).startsWith('Lớp A · Thi thử cả đề · Hạn '), 'giáo viên thấy tên lớp')
  want(!notificationDetail(base).includes('Lớp A'), 'học viên không cần tên lớp')
  want(notificationDetail(book).startsWith('Học 20 từ mới'), 'sổ từ: số từ phải học')
}

process.exit(h.summary('đường dẫn và câu chữ của thông báo đúng'))
