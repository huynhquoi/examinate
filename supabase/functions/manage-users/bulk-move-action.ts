import { serverError } from './account-helpers.ts'
import { ActionError, type Body, parseId } from './input.ts'
import { type Caller, loadClassId, MAX_BULK } from './student-actions.ts'

export function parseIds(value: unknown): string[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_BULK) {
    throw new ActionError(400, 'bad_request', `Chọn 1–${MAX_BULK} học viên mỗi lần.`)
  }
  const ids = value.map((id) => parseId(id, 'studentIds').toLowerCase())
  if (new Set(ids).size !== ids.length) throw new ActionError(400, 'bad_request', 'Danh sách có học viên trùng nhau.')
  return ids
}

// All or nothing: one student the caller may not touch rejects the whole batch.
export async function moveStudents(caller: Caller, body: Body) {
  const ids = parseIds(body.studentIds)
  const denied = () =>
    new ActionError(403, 'forbidden', 'Có học viên không tồn tại hoặc không thuộc lớp của bạn. Chưa chuyển ai.')

  // RLS on students is can_view_student(), so rows the caller may not see are simply missing.
  const { data: visible, error } = await caller.asUser.from('students').select('id, user_id').in('id', ids)
  if (error) throw serverError('đọc students', error.code)
  if (visible.length !== ids.length) throw denied()

  const accountIds = visible.flatMap((s) => (s.user_id === null ? [] : [s.user_id]))
  if (accountIds.length > 0) {
    const { data: staff, error: staffError } = await caller.admin
      .from('profiles').select('user_id').in('user_id', accountIds).neq('role', 'student')
    if (staffError) throw serverError('đọc profiles', staffError.code)
    if (staff.length > 0) throw denied()
  }

  const classId = await loadClassId(caller, body)
  const { data: moved, error: moveError } = await caller.admin
    .from('students').update({ class_id: classId }).in('id', ids).select('id')
  if (moveError) throw serverError('chuyển lớp', moveError.code)
  // Only a student deleted since the check above can be missing here; the others have already moved.
  if (moved.length !== ids.length) {
    const gone = ids.length - moved.length
    throw new ActionError(409, 'partial_move', `Đã xếp lớp ${moved.length} em. ${gone} em không còn trong hệ thống.`)
  }
  return { moved: moved.length }
}
