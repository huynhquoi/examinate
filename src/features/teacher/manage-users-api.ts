import { supabase } from '@/lib/supabase-client'
import { withFunctionRegion } from '@/lib/edge-function-region'
import { unwrapFunctionResponse } from './unwrap-function-response'

export type StudentFields = {
  fullName: string
  studentCode: string | null
}
export type NewStudent = StudentFields & { email: string | null }
// The server makes every password and returns it once.
export type IssuedPassword = { password: string | null }
export type BulkRowResult = { ok: boolean; message?: string }

const BULK_CHUNK = 50

function call<T>(action: string, body: Record<string, unknown>): Promise<T> {
  return unwrapFunctionResponse<T>(
    supabase.functions.invoke(withFunctionRegion('manage-users'), { body: { action, ...body } }),
  )
}

export const updateStudent = (studentId: string, fields: Partial<StudentFields>) =>
  call('update-student', { studentId, ...fields })

export const moveStudent = (studentId: string, classId: string) => call('move-student', { studentId, classId })

export const moveStudents = (studentIds: string[], classId: string) =>
  call<{ moved: number }>('move-students', { studentIds, classId })

export const removeFromClass = (classId: string, studentIds: string[]) =>
  call<{ removed: number }>('remove-from-class', { classId, studentIds })

export const setAccount = (studentId: string, email: string, withPassword: boolean) =>
  call<IssuedPassword>('set-account', { studentId, email, withPassword })

export const resetPassword = (studentId: string) => call<IssuedPassword>('reset-password', { studentId })

export const deleteStudent = (studentId: string) => call('delete-student', { studentId })

export async function bulkCreateStudents(classId: string, rows: NewStudent[]): Promise<BulkRowResult[]> {
  const results: BulkRowResult[] = []
  for (let i = 0; i < rows.length; i += BULK_CHUNK) {
    const chunk = rows.slice(i, i + BULK_CHUNK)
    try {
      results.push(...(await call<{ results: BulkRowResult[] }>('bulk-create', { classId, rows: chunk })).results)
    } catch (err) {
      // Earlier chunks are already saved, so report the rest per row instead of failing the whole paste.
      const message = err instanceof Error ? err.message : 'Ghi thất bại.'
      results.push(...rows.slice(i).map(() => ({ ok: false, message: `${message} Xem lại danh sách trước khi gửi lại.` })))
      break
    }
  }
  return results
}

export const createTeacher = (teacher: { fullName: string; email: string; withPassword: boolean }) =>
  call<IssuedPassword>('create-teacher', teacher)

export type UserChange =
  | { action: 'set-role'; role: 'student' | 'teacher' }
  | { action: 'set-disabled'; disabled: boolean }
  | { action: 'set-user-password' }
  | { action: 'delete-orphan' }

export const updateUser = ({ userId, change: { action, ...fields } }: { userId: string; change: UserChange }) =>
  call<Partial<IssuedPassword>>(action, { userId, ...fields })

export const reassignClass = (input: { classId: string; teacherId: string }) => call('reassign-class', input)
