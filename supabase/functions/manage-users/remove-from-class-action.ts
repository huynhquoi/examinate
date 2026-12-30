import { serverError } from './account-helpers.ts'
import { parseIds } from './bulk-move-action.ts'
import { ActionError, type Body } from './input.ts'
import { type Caller, loadClassId } from './student-actions.ts'

// All or nothing. Only the class link goes: the account and every past result stay.
export async function removeFromClass(caller: Caller, body: Body) {
  const ids = parseIds(body.studentIds)
  const classId = await loadClassId(caller, body)

  // One answer for "in another class", "already removed" and "does not exist", so ids cannot be probed.
  const { data: members, error } = await caller.asUser
    .from('students').select('id').eq('class_id', classId).in('id', ids)
  if (error) throw serverError('đọc students', error.code)
  if (members.length !== ids.length) {
    throw new ActionError(409, 'not_in_class', 'Có học viên không còn ở lớp này. Chưa gỡ ai. Tải lại trang rồi thử lại.')
  }

  const { data: removed, error: removeError } = await caller.admin
    .from('students').update({ class_id: null }).eq('class_id', classId).in('id', ids).select('id')
  if (removeError) throw serverError('gỡ khỏi lớp', removeError.code)
  if (removed.length !== ids.length) {
    const gone = ids.length - removed.length
    throw new ActionError(409, 'partial_remove', `Đã gỡ ${removed.length} em. ${gone} em vừa rời lớp trước đó.`)
  }
  return { removed: removed.length }
}
