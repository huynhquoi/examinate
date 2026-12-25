import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase-client'
import * as api from './manage-users-api'

export type StudentSummary = {
  id: string
  full_name: string
  student_code: string | null
  email: string | null
  class_id: string | null
}
export type Student = StudentSummary & { class_name: string | null }

// Shared prefix: a change to a student or a class refreshes every list that shows it.
export const ROSTER_KEY = ['teacher', 'roster'] as const

export function useStudents() {
  return useQuery({
    queryKey: [...ROSTER_KEY, 'students'],
    queryFn: async (): Promise<Student[]> => {
      const { data, error } = await supabase.rpc('admin_list_students')
      if (error) throw new Error(error.message)
      return (data ?? []) as Student[]
    },
  })
}

export function useStudent(studentId: string | undefined) {
  return useQuery({
    queryKey: [...ROSTER_KEY, 'student', studentId ?? ''],
    enabled: studentId !== undefined,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('students')
        .select('full_name, student_code, class:classes(id, name)')
        .eq('id', studentId ?? '')
        .maybeSingle<{ full_name: string; student_code: string | null; class: { id: string; name: string } | null }>()
      if (error) throw new Error(error.message)
      return data
    },
  })
}

function useStudentMutation<TInput, TResult>(mutationFn: (input: TInput) => Promise<TResult>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn,
    // Settled, not success: a bulk or two-step write can fail after part of it was saved.
    // Not awaited: a one-time password must show as soon as the write is done, whatever the refetch does.
    onSettled: () => void qc.invalidateQueries({ queryKey: ROSTER_KEY }),
  })
}

export const useBulkAddStudents = () =>
  useStudentMutation(({ classId, rows }: { classId: string; rows: api.NewStudent[] }) =>
    api.bulkCreateStudents(classId, rows),
  )

type StudentEdit = { studentId: string; fields: api.StudentFields; moveToClassId: string | null }

export const useEditStudent = () =>
  useStudentMutation(async ({ studentId, fields, moveToClassId }: StudentEdit) => {
    await api.updateStudent(studentId, fields)
    if (moveToClassId !== null) await api.moveStudent(studentId, moveToClassId)
  })

export const useDeleteStudent = () => useStudentMutation(api.deleteStudent)

// email = null keeps the current login email and only sets a new password.
export const useSaveAccount = () =>
  useStudentMutation((input: { studentId: string; email: string | null; password: string | null }) => {
    if (input.email !== null) return api.setAccount(input.studentId, input.email, input.password)
    if (input.password !== null) return api.resetPassword(input.studentId, input.password)
    throw new Error('Không có gì để lưu.')
  })
