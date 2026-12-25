import { changePassword, createAccount, deleteAccount, serverError } from './account-helpers.ts'
import { ActionError, type Body, parseEmail, parseId, parseName, parseOptionalPassword, parsePassword } from './input.ts'
import type { Caller } from './student-actions.ts'

type Target = { userId: string; role: string | null; studentId: string | null }

// Every action here refuses an admin target, so nobody can be locked out or taken over through this function.
async function loadTarget({ admin }: Caller, body: Body): Promise<Target> {
  const userId = parseId(body.userId, 'userId')
  const [account, profile, student] = await Promise.all([
    admin.auth.admin.getUserById(userId),
    admin.from('profiles').select('role').eq('user_id', userId).maybeSingle(),
    admin.from('students').select('id').eq('user_id', userId).maybeSingle(),
  ])
  if (profile.error || student.error) throw serverError('đọc tài khoản', (profile.error ?? student.error)?.code)
  if (!account.data.user) throw new ActionError(404, 'not_found', 'Tài khoản không tồn tại. Tải lại trang.')
  if (profile.data?.role === 'admin') {
    throw new ActionError(409, 'is_admin', 'Không đổi được tài khoản quản trị ở đây.')
  }
  return { userId, role: profile.data?.role ?? null, studentId: student.data?.id ?? null }
}

export async function createTeacher(caller: Caller, body: Body) {
  const fullName = parseName(body.fullName)
  const email = parseEmail(body.email)
  const password = parseOptionalPassword(body.password)

  // Teachers practise too, so they own a students row like everyone else, but never sit in a class.
  const { data, error } = await caller.admin
    .from('students').insert({ full_name: fullName, created_by: caller.userId }).select('id').single()
  if (error || !data) throw serverError('ghi students', error?.code)
  try {
    return { userId: await createAccount(caller.admin, data.id, email, password, 'teacher') }
  } catch (err) {
    const { error: undoError } = await caller.admin.from('students').delete().eq('id', data.id)
    if (undoError) console.error(`manage-users: hoàn tác students lỗi ${undoError.code}`)
    throw err
  }
}

export async function setRole(caller: Caller, body: Body) {
  const role = body.role
  if (role !== 'teacher' && role !== 'student') {
    throw new ActionError(400, 'bad_request', 'Vai trò chỉ có thể là giáo viên hoặc học viên.')
  }
  // Whoever issued the student account may know its password, so a promotion always replaces it.
  const password = role === 'teacher' ? parsePassword(body.password) : null
  const target = await loadTarget(caller, body)
  if (target.role === null || target.studentId === null) {
    throw new ActionError(409, 'orphan', 'Tài khoản này thiếu hồ sơ. Xoá rồi tạo lại.')
  }

  if (role === 'student') {
    const { count, error } = await caller.admin
      .from('classes').select('id', { count: 'exact', head: true }).eq('teacher_id', target.userId)
    if (error) throw serverError('đếm lớp', error.code)
    if ((count ?? 0) > 0) {
      throw new ActionError(409, 'has_classes', 'Người này còn lớp. Chuyển lớp cho giáo viên khác trước.')
    }
  } else {
    // Out of the class first: a teacher must never show up as a student of someone else's class.
    const { error } = await caller.admin.from('students').update({ class_id: null }).eq('id', target.studentId)
    if (error) throw serverError('gỡ lớp', error.code)
    // Before the role: if this fails nobody has been promoted with the old password.
    if (target.role !== 'teacher' && password !== null) await changePassword(caller.admin, target.userId, password)
  }

  const { error } = await caller.admin.from('profiles').update({ role }).eq('user_id', target.userId).neq('role', 'admin')
  if (error) throw serverError('đổi role', error.code)
  return {}
}

export async function setDisabled(caller: Caller, body: Body) {
  if (typeof body.disabled !== 'boolean') throw new ActionError(400, 'bad_request', 'Thiếu disabled.')
  const target = await loadTarget(caller, body)
  const { error } = await caller.admin
    .from('profiles').update({ is_disabled: body.disabled }).eq('user_id', target.userId).neq('role', 'admin')
  if (error) throw serverError('vô hiệu hoá', error.code)
  return {}
}

export async function setUserPassword(caller: Caller, body: Body) {
  const password = parsePassword(body.password)
  const target = await loadTarget(caller, body)
  await changePassword(caller.admin, target.userId, password)
  return {}
}

// Left behind when an undo step failed; an account with a student history is never deleted here.
export async function deleteOrphan(caller: Caller, body: Body) {
  const target = await loadTarget(caller, body)
  if (target.studentId !== null) {
    throw new ActionError(409, 'not_orphan', 'Tài khoản này đang có hồ sơ nên không xoá ở đây được.')
  }
  const { count, error } = await caller.admin
    .from('classes').select('id', { count: 'exact', head: true }).eq('teacher_id', target.userId)
  if (error) throw serverError('đếm lớp', error.code)
  if ((count ?? 0) > 0) {
    throw new ActionError(409, 'has_classes', 'Tài khoản này còn lớp. Chuyển lớp cho giáo viên khác trước.')
  }
  await deleteAccount(caller.admin, target.userId, caller.userId)
  return {}
}

export async function reassignClass(caller: Caller, body: Body) {
  const classId = parseId(body.classId, 'classId')
  const teacherId = parseId(body.teacherId, 'teacherId')
  const { data: teacher, error: teacherError } = await caller.admin
    .from('profiles').select('role, is_disabled').eq('user_id', teacherId).maybeSingle()
  if (teacherError) throw serverError('đọc profiles', teacherError.code)
  if (!teacher || teacher.is_disabled || teacher.role === 'student') {
    throw new ActionError(400, 'bad_request', 'Người nhận lớp phải là giáo viên đang hoạt động.')
  }

  const { data, error } = await caller.admin
    .from('classes').update({ teacher_id: teacherId }).eq('id', classId).select('id')
  if (error?.code === '23505') {
    throw new ActionError(409, 'class_name_taken', 'Giáo viên đó đã có lớp cùng tên. Đổi tên lớp trước.')
  }
  if (error) throw serverError('chuyển chủ lớp', error.code)
  if (data.length === 0) throw new ActionError(404, 'not_found', 'Lớp không tồn tại. Tải lại trang.')
  return {}
}
