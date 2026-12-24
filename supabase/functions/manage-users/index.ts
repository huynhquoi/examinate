import { handlePreflight, json } from '../_shared/http.ts'
import { requireRole } from '../_shared/require-role.ts'
import { ActionError, type Body } from './input.ts'
import {
  bulkCreate, type Caller, createStudent, deleteStudent, moveStudent, resetPassword, setAccount, updateStudent,
} from './student-actions.ts'

const ACTIONS: Record<string, (caller: Caller, body: Body) => Promise<Record<string, unknown>>> = {
  'create-student': createStudent,
  'bulk-create': bulkCreate,
  'update-student': updateStudent,
  'move-student': moveStudent,
  'set-account': setAccount,
  'reset-password': resetPassword,
  'delete-student': deleteStudent,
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
  if (!Object.hasOwn(ACTIONS, action)) {
    return json({ error: 'bad_request', message: 'action không hợp lệ.' }, 400)
  }

  try {
    return json({ ok: true, ...(await ACTIONS[action]({ admin: gate.admin, asUser: gate.asUser, userId: gate.userId }, body)) })
  } catch (err) {
    if (err instanceof ActionError) return err.toResponse()
    console.error(`manage-users ${action}: ${err instanceof Error ? err.message : String(err)}`)
    return json({ error: 'server_error', message: 'Lỗi hệ thống. Thử lại sau ít phút.' }, 500)
  }
})
