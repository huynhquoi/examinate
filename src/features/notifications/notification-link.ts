import { assignmentPath } from '../../lib/assignment-path'

export type NotificationKind = 'assigned' | 'due_changed' | 'due_soon' | 'submitted' | 'closed'

export type AppNotification = {
  id: string
  kind: NotificationKind
  created_at: string
  read_at: string | null
  done_count: number | null
  total_count: number | null
  assignment_id: string
  class_id: string
  class_name: string
  target_kind: 'exam' | 'vocab_book'
  target_id: string
  target_name: string
  parts: number[] | null
  new_words: number | null
  due_at: string
}

export function isTeacherKind(kind: NotificationKind): boolean {
  return kind === 'submitted' || kind === 'closed'
}

export function notificationPath(n: AppNotification, role: 'admin' | 'teacher' | 'student'): string {
  if (isTeacherKind(n.kind)) {
    return `${role === 'admin' ? '/admin' : ''}/classes/${n.class_id}/assignments/${n.assignment_id}`
  }
  return assignmentPath({ kind: n.target_kind, targetId: n.target_id, parts: n.parts })
}
