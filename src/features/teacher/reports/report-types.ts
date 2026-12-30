import type { AssignmentKind } from '../assignments/assignment-status'

export const COMMENT_FIELDS = [
  { key: 'general', label: 'Nhận xét chung' },
  { key: 'strengths', label: 'Điểm mạnh' },
  { key: 'improvements', label: 'Điểm cần cải thiện' },
  { key: 'next_plan', label: 'Kế hoạch học tiếp' },
  { key: 'next_target', label: 'Mục tiêu tiếp theo' },
  { key: 'message', label: 'Lời nhắn của giáo viên' },
] as const
export const COMMENT_MAX = 2000

export type CommentKey = (typeof COMMENT_FIELDS)[number]['key']
export type ReportComments = Partial<Record<CommentKey, string>>

export type ReportStatus = 'draft' | 'final'

export type ReportScore = {
  attempt_id: string
  title: string
  submitted_at: string
  total: number
  listening: number
  reading: number
}

export type ReportAssignmentStatus = 'on_time' | 'late' | 'open' | 'overdue'

export type ReportAssignment = {
  kind: AssignmentKind
  title: string
  parts: number[] | null
  new_words: number | null
  created_at: string
  due_at: string
  completed_at: string | null
  status: ReportAssignmentStatus
}

export type ReportAttendance = {
  marked: number
  present: number
  absent: number
  unmarked: number
  // Oldest first.
  absences: { starts_at: string; reason: string; note: string | null }[]
}

// A final report keeps this JSON forever, so old shapes must stay readable.
export type ReportData = {
  schema: 1
  student: { name: string; code: string | null }
  class: { id: string; name: string; teacher_name: string | null }
  // YYYY-MM-DD, days in Vietnam.
  period: { from: string; to: string }
  target_total: number | null
  entry: { total: number | null; listening: number | null; reading: number | null }
  final: ReportScore | null
  gain: number | null
  full_count: number
  part_count: number
  best: number | null
  average: number | null
  recent_average: number | null
  recent_count: number
  // Oldest first.
  trend: ReportScore[]
  parts: { part: number; correct: number; answered: number; skipped: number }[]
  assignment_counts: { total: number; on_time: number; late: number; open: number; overdue: number }
  assignments: ReportAssignment[]
  study_days: number
  // Missing in reports finalised before attendance existed; null when the class had no session in the period.
  attendance?: ReportAttendance | null
}

export type Report = {
  id: string
  student_id: string
  status: ReportStatus
  version: number | null
  period_from: string
  period_to: string
  comments: ReportComments
  final_attempt_id: string | null
  // Sent back untouched: parsing it would drop the microseconds the server compares.
  updated_at: string
  finalized_at: string | null
  // NULL only for a draft whose class was deleted.
  data: ReportData | null
}

export type ReportListItem = {
  id: string
  status: ReportStatus
  version: number | null
  class_id: string | null
  class_name: string | null
  period_from: string
  period_to: string
  updated_at: string
  finalized_at: string | null
}
