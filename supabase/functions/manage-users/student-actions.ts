import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { changeEmail, createAccount, deleteAccount, issuePassword, serverError } from './account-helpers.ts'
import {
  ActionError, type Body, parseEmail, parseFlag, parseId, parseLabel, parseName, parseOptionalEmail,
} from './input.ts'

export const MAX_BULK = 50

const nameKey = (name: string) => name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi')

export type Caller = { admin: SupabaseClient; asUser: SupabaseClient; userId: string; role: 'admin' | 'teacher' }

type StudentInput = {
  fullName: string
  studentCode: string | null
  email: string | null
  withPassword: boolean
}

const parseStudent = (raw: Body): StudentInput => ({
  fullName: parseName(raw.fullName),
  studentCode: parseLabel(raw.studentCode, 'Mã học sinh'),
  email: parseOptionalEmail(raw.email),
  withPassword: parseFlag(raw.withPassword, 'withPassword'),
})

// RLS on classes answers for the caller: a teacher only finds their own classes.
export async function loadClassId({ asUser }: Caller, body: Body): Promise<string> {
  const classId = parseId(body.classId, 'classId')
  const { data, error } = await asUser.from('classes').select('id').eq('id', classId).maybeSingle()
  if (error) throw serverError('đọc classes', error.code)
  if (!data) throw new ActionError(403, 'forbidden', 'Lớp không tồn tại hoặc không phải lớp của bạn.')
  return data.id
}

type Inserted = { studentId: string; password: string | null }

async function insertStudent({ admin, userId }: Caller, classId: string, input: StudentInput): Promise<Inserted> {
  if (input.withPassword && input.email === null) {
    throw new ActionError(400, 'bad_request', 'Có mật khẩu thì phải có email.')
  }
  const { data, error } = await admin
    .from('students')
    .insert({
      full_name: input.fullName,
      student_code: input.studentCode,
      class_id: classId,
      created_by: userId,
    })
    .select('id')
    .single()
  if (error || !data) throw serverError('ghi students', error?.code)

  if (input.email !== null) {
    try {
      const { password } = await createAccount(admin, data.id, input.email, input.withPassword)
      return { studentId: data.id, password }
    } catch (err) {
      const { error: undoError } = await admin.from('students').delete().eq('id', data.id)
      if (undoError) console.error(`manage-users: hoàn tác students lỗi ${undoError.code}`)
      throw err
    }
  }
  return { studentId: data.id, password: null }
}

// The caller must be allowed to see the student, who must not be the practice row of a staff account.
type LoadedStudent = { id: string; accountId: string | null; isDisabled: boolean }

async function loadStudent({ admin, asUser }: Caller, body: Body): Promise<LoadedStudent> {
  const studentId = parseId(body.studentId, 'studentId')
  const denied = () =>
    new ActionError(403, 'forbidden', 'Học viên không tồn tại hoặc không thuộc lớp của bạn.')

  const { data: canView, error: viewError } = await asUser.rpc('can_view_student', { p_student_id: studentId })
  if (viewError) throw serverError('can_view_student', viewError.code)
  if (canView !== true) throw denied()

  const { data, error } = await admin
    .from('students')
    .select('id, user_id')
    .eq('id', studentId)
    .maybeSingle()
  if (error) throw serverError('đọc students', error.code)
  if (!data) throw denied()

  let isDisabled = false
  if (data.user_id !== null) {
    const { data: profile, error: profileError } = await admin
      .from('profiles')
      .select('role, is_disabled')
      .eq('user_id', data.user_id)
      .maybeSingle()
    if (profileError) throw serverError('đọc profiles', profileError.code)
    if (profile && profile.role !== 'student') throw denied()
    isDisabled = profile?.is_disabled === true
  }
  return { id: data.id, accountId: data.user_id, isDisabled }
}

// Only the admin disables accounts, so a teacher must not undo it by deleting and re-creating the student.
async function loadStudentForAccount(caller: Caller, body: Body): Promise<LoadedStudent> {
  const student = await loadStudent(caller, body)
  if (student.isDisabled && caller.role !== 'admin') {
    throw new ActionError(403, 'account_disabled', 'Tài khoản này đang bị quản trị vô hiệu. Liên hệ quản trị để đổi hoặc xoá.')
  }
  return student
}

export async function createStudent(caller: Caller, body: Body) {
  const input = parseStudent(body)
  return { ...(await insertStudent(caller, await loadClassId(caller, body), input)) }
}

export async function bulkCreate(caller: Caller, body: Body) {
  if (!Array.isArray(body.rows) || body.rows.length === 0 || body.rows.length > MAX_BULK) {
    throw new ActionError(400, 'bad_request', `Cần 1–${MAX_BULK} dòng mỗi lần.`)
  }
  const classId = await loadClassId(caller, body)
  const { data: existing, error } = await caller.asUser.from('students').select('full_name').eq('class_id', classId).limit(1000)
  if (error) throw serverError('đọc students', error.code)
  const known = new Set(existing.map((s) => nameKey(s.full_name)))

  // Rows are independent: one bad row is reported and the rest still go in.
  const results: { ok: boolean; message?: string }[] = []
  for (const raw of body.rows) {
    try {
      const input = { ...parseStudent((raw ?? {}) as Body), withPassword: false }
      // Pasting the roster again must not give a known student a second, empty history.
      if (known.has(nameKey(input.fullName))) {
        throw new ActionError(409, 'student_exists', 'Lớp đã có học viên tên này. Cùng một em: dùng nút "Cấp tài khoản". Em khác trùng tên: thêm chữ phân biệt vào tên.')
      }
      await insertStudent(caller, classId, input)
      known.add(nameKey(input.fullName))
      results.push({ ok: true })
    } catch (err) {
      if (!(err instanceof ActionError)) throw err
      results.push({ ok: false, message: err.message })
    }
  }
  return { results }
}

export async function updateStudent(caller: Caller, body: Body) {
  const student = await loadStudent(caller, body)
  const patch: Record<string, string | null> = {}
  if (body.fullName !== undefined) patch.full_name = parseName(body.fullName)
  if (body.studentCode !== undefined) patch.student_code = parseLabel(body.studentCode, 'Mã học sinh')
  if (Object.keys(patch).length === 0) throw new ActionError(400, 'bad_request', 'Không có gì để sửa.')

  const { error } = await caller.admin.from('students').update(patch).eq('id', student.id)
  if (error) throw serverError('sửa students', error.code)
  return {}
}

export async function moveStudent(caller: Caller, body: Body) {
  const student = await loadStudent(caller, body)
  const classId = await loadClassId(caller, body)
  const { error } = await caller.admin.from('students').update({ class_id: classId }).eq('id', student.id)
  if (error) throw serverError('chuyển lớp', error.code)
  return {}
}

export async function setAccount(caller: Caller, body: Body) {
  const student = await loadStudentForAccount(caller, body)
  const email = parseEmail(body.email)
  const withPassword = parseFlag(body.withPassword, 'withPassword')
  if (student.accountId === null) {
    const { password } = await createAccount(caller.admin, student.id, email, withPassword)
    return { password }
  }
  await changeEmail(caller.admin, student.accountId, email)
  return { password: withPassword ? await issuePassword(caller.admin, student.accountId) : null }
}

export async function resetPassword(caller: Caller, body: Body) {
  const student = await loadStudentForAccount(caller, body)
  if (student.accountId === null) {
    throw new ActionError(409, 'no_account', 'Học viên chưa có tài khoản. Cấp tài khoản trước.')
  }
  return { password: await issuePassword(caller.admin, student.accountId) }
}

export async function deleteStudent(caller: Caller, body: Body) {
  const student = await loadStudentForAccount(caller, body)
  // Account first: if the second step fails the row is still listed and the delete can be retried.
  if (student.accountId !== null) await deleteAccount(caller.admin, student.accountId, caller.userId)
  const { error } = await caller.admin.from('students').delete().eq('id', student.id)
  if (error) throw serverError('xoá students', error.code)
  return {}
}
