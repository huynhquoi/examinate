import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { generatePassword } from './generate-password.ts'
import { ActionError } from './input.ts'

const EMAIL_TAKEN = () => new ActionError(409, 'email_taken', 'Email này đã được dùng cho tài khoản khác.')

export const serverError = (where: string, detail: string | undefined) => {
  // Never log the email or password here.
  console.error(`manage-users: ${where} — ${detail ?? '?'}`)
  return new ActionError(500, 'server_error', 'Lỗi hệ thống. Thử lại sau ít phút.')
}

type AuthFailure = { code?: string; message: string }

function authError(where: string, error: AuthFailure): ActionError {
  if (error.code === 'email_exists' || error.code === 'user_already_exists') return EMAIL_TAKEN()
  if (error.code === 'weak_password') {
    return new ActionError(400, 'bad_request', 'Mật khẩu quá yếu.')
  }
  return serverError(where, error.code ?? error.message)
}

export async function createAccount(
  admin: SupabaseClient,
  studentId: string,
  email: string,
  withPassword: boolean,
  role: 'student' | 'teacher' = 'student',
): Promise<{ userId: string; password: string | null }> {
  const password = withPassword ? generatePassword() : null
  // Pre-confirmed: linking Google to an unconfirmed account makes Auth drop its password identity.
  const { data, error } = await admin.auth.admin.createUser({
    email,
    email_confirm: true,
    ...(password !== null ? { password } : {}),
  })
  if (error || !data.user) throw authError('createUser', error ?? { message: 'thiếu user' })
  const userId = data.user.id

  try {
    const { error: profileError } = await admin.from('profiles').insert({ user_id: userId, role })
    if (profileError) throw serverError('ghi profiles', profileError.code)

    const { data: linked, error: linkError } = await admin
      .from('students')
      .update({ user_id: userId })
      .eq('id', studentId)
      .is('user_id', null)
      .select('id')
    if (linkError) throw serverError('gắn user_id', linkError.code)
    if (linked.length !== 1) {
      throw new ActionError(409, 'account_exists', 'Người này vừa được cấp tài khoản. Tải lại trang.')
    }
  } catch (err) {
    const { error: undoError } = await admin.auth.admin.deleteUser(userId)
    if (undoError) console.error(`manage-users: tài khoản mồ côi ${userId} — ${undoError.code ?? undoError.message}`)
    throw err
  }
  return { userId, password }
}

export async function deleteAccount(admin: SupabaseClient, userId: string, heirId: string): Promise<void> {
  // students.created_by restricts the delete; it is only a trace, so it moves to whoever removes the account.
  const { error: heirError } = await admin.from('students').update({ created_by: heirId }).eq('created_by', userId)
  if (heirError) throw serverError('chuyển created_by', heirError.code)
  const { error } = await admin.auth.admin.deleteUser(userId)
  if (error) throw serverError('deleteUser', error.code ?? error.message)
}

export async function changeEmail(admin: SupabaseClient, userId: string, email: string): Promise<void> {
  const { data: current, error: readError } = await admin.auth.admin.getUserById(userId)
  if (readError) throw serverError('getUserById', readError.code)
  if (current.user?.email === email) return

  const { data: taken, error: takenError } = await admin.rpc('account_email_taken', { p_email: email, p_except: userId })
  if (takenError) throw serverError('account_email_taken', takenError.code)
  if (taken) throw EMAIL_TAKEN()

  const { error } = await admin.auth.admin.updateUserById(userId, { email, email_confirm: true })
  // A trigger on auth.users drops the old Google link and sessions in the same transaction.
  if (error) throw authError('đổi email', error)
}

// Returned to the caller once, never stored or logged.
export async function issuePassword(admin: SupabaseClient, userId: string): Promise<string> {
  const password = generatePassword()
  const { error } = await admin.auth.admin.updateUserById(userId, { password })
  if (error) throw authError('đổi mật khẩu', error)
  return password
}
