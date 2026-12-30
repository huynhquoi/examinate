import { supabase } from '@/lib/supabase-client'
import type { AttendanceEntry, Roster } from './attendance-draft'
import type { DueSession } from './attendance-due'

const ERRORS: Record<string, string> = {
  invalid_attendance: 'Danh sách học viên vừa thay đổi. Tải lại danh sách rồi điểm danh tiếp.',
  reason_required: 'Có em nghỉ nhưng chưa chọn lý do.',
  note_required: 'Chọn "Khác" thì cần ghi rõ lý do.',
  note_too_long: 'Ghi chú tối đa 300 ký tự.',
  attendance_changed: 'Buổi này vừa được điểm danh hoặc sửa ở nơi khác. Tải lại danh sách để xem bản mới.',
  session_not_markable: 'Buổi này chưa tới giờ học hoặc đã huỷ nên không điểm danh được.',
}

// The list on screen is out of date, so sending it again can only fail again.
export class StaleRosterError extends Error {}
const STALE = ['invalid_attendance', 'attendance_changed']

const NETWORK_ERROR = 'Không kết nối được. Lựa chọn của bạn còn nguyên, hãy thử lại.'

async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args)
  if (!error) return data as T
  if (error.code === '42501') throw new Error('Không tìm thấy buổi học này. Lịch có thể vừa được sửa, hãy tải lại trang.')
  if (STALE.includes(error.message)) throw new StaleRosterError(ERRORS[error.message])
  // The database's own text can quote the row, and a row holds the absence reason.
  throw new Error(ERRORS[error.message] ?? (error.code ? 'Không lưu được điểm danh. Thử lại.' : NETWORK_ERROR))
}

export const loadRoster = (sessionId: string) => rpc<Roster>('class_attendance', { p_session_id: sessionId })

// The popup and the class pages keep separate data; this event tells each about a save made in the other.
export const ATTENDANCE_CHANGED = 'attendance-changed'

async function change(name: string, args: Record<string, unknown>) {
  await rpc(name, args)
  window.dispatchEvent(new Event(ATTENDANCE_CHANGED))
}

export const saveAttendance = (sessionId: string, entries: AttendanceEntry[], markedAt: string | null) =>
  change('class_attendance_save', { p_session_id: sessionId, p_entries: entries, p_expected_marked_at: markedAt })

export const clearAttendance = (sessionId: string, markedAt: string | null) =>
  change('class_attendance_clear', { p_session_id: sessionId, p_expected_marked_at: markedAt })

export async function loadDue(): Promise<{ now: string; sessions: DueSession[] } | null> {
  try {
    const { data, error } = await supabase.rpc('attendance_due')
    return error ? null : (data as { now: string; sessions: DueSession[] })
  } catch {
    return null
  }
}
