import { handlePreflight, json } from '../_shared/http.ts'
import { requireRole } from '../_shared/require-role.ts'
import { moveStudents } from './bulk-move-action.ts'
import { ActionError, type Body, sendsPassword } from './input.ts'
import { removeFromClass } from './remove-from-class-action.ts'
import {
  createTeacher, deleteOrphan, reassignClass, setDisabled, setRole, setUserPassword,
} from './staff-actions.ts'
import {
  bulkCreate, type Caller, createStudent, deleteStudent, moveStudent, resetPassword, setAccount, updateStudent,
} from './student-actions.ts'

type Action = (caller: Caller, body: Body) => Promise<Record<string, unknown>>

const STUDENT_ACTIONS: Record<string, Action> = {
  'create-student': createStudent,
  'bulk-create': bulkCreate,
  'update-student': updateStudent,
  'move-student': moveStudent,
  'move-students': moveStudents,
  'remove-from-class': removeFromClass,
  'set-account': setAccount,
  'reset-password': resetPassword,
  'delete-student': deleteStudent,
}

const ADMIN_ACTIONS: Record<string, Action> = {
  'create-teacher': createTeacher,
  'set-role': setRole,
  'set-disabled': setDisabled,
  'set-user-password': setUserPassword,
  'delete-orphan': deleteOrphan,
  'reassign-class': reassignClass,
}

Deno.serve(async (req) => {
  const early = handlePreflight(req)
  if (early) return early

  const gate = await requireRole(req, ['admin', 'teacher'])
  if (!gate.ok) return gate.response

  let body: Body
  try {
    body = ((await req.json()) ?? {}) as Body
  } catch {
    return json({ error: 'bad_request', message: 'Body phải là JSON.' }, 400)
  }

  const action = String(body.action ?? '')
  const isAdminAction = Object.hasOwn(ADMIN_ACTIONS, action)
  if (!isAdminAction && !Object.hasOwn(STUDENT_ACTIONS, action)) {
    return json({ error: 'bad_request', message: 'action không hợp lệ.' }, 400)
  }
  if (isAdminAction && gate.role !== 'admin') {
    return json({ error: 'forbidden', message: 'Tài khoản không có quyền thực hiện việc này.' }, 403)
  }
  if (sendsPassword(body)) {
    return json({ error: 'bad_request', message: 'Mật khẩu do hệ thống tự tạo. Tải lại trang rồi thử lại.' }, 400)
  }
  const run = isAdminAction ? ADMIN_ACTIONS[action] : STUDENT_ACTIONS[action]

  try {
    return json({ ok: true, ...(await run({ admin: gate.admin, asUser: gate.asUser, userId: gate.userId, role: gate.role }, body)) })
  } catch (err) {
    if (err instanceof ActionError) return err.toResponse()
    console.error(`manage-users ${action}: ${err instanceof Error ? err.message : String(err)}`)
    return json({ error: 'server_error', message: 'Lỗi hệ thống. Thử lại sau ít phút.' }, 500)
  }
})
