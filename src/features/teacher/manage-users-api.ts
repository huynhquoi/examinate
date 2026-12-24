import { supabase } from '@/lib/supabase-client'
import { withFunctionRegion } from '@/lib/edge-function-region'
import { unwrapFunctionResponse } from './unwrap-function-response'

export type StudentFields = {
  fullName: string
  studentCode: string | null
}
export type NewStudent = StudentFields & { email: string | null }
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

export const setAccount = (studentId: string, email: string, password: string | null) =>
  call('set-account', { studentId, email, password })

export const resetPassword = (studentId: string, password: string) =>
  call('reset-password', { studentId, password })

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
