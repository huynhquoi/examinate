import { studyScopeLabel } from '../practice/exam-activity'
import { isTeacherKind, type AppNotification } from './notification-link'

const DATE_TIME = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' })

export function formatNotificationTime(iso: string): string {
  return DATE_TIME.format(new Date(iso))
}

export function notificationTitle(n: AppNotification, now: number): string {
  switch (n.kind) {
    case 'assigned':
      return 'Bạn có bài mới được giao'
    case 'due_changed':
      return 'Bài được giao đã đổi hạn'
    case 'due_soon':
      return Date.parse(n.due_at) > now ? 'Bài sắp hết hạn, bạn chưa làm xong' : 'Bài đã quá hạn, vẫn làm được'
    case 'submitted':
      return `${n.done_count}/${n.total_count} học viên đã làm xong`
    case 'closed':
      return `Bài giao đã hết hạn, ${n.done_count}/${n.total_count} học viên làm xong`
  }
}

export function notificationDetail(n: AppNotification): string {
  const scope =
    n.target_kind === 'vocab_book'
      ? `Học ${n.new_words} từ mới`
      : n.parts === null
        ? 'Thi thử cả đề'
        : `Thi thử ${studyScopeLabel(n.parts)}`
  const due = `Hạn ${formatNotificationTime(n.due_at)}`
  return [isTeacherKind(n.kind) ? n.class_name : null, scope, due].filter(Boolean).join(' · ')
}
