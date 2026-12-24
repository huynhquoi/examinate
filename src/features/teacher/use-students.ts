import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase-client'
import * as api from './manage-users-api'

export type Student = {
  id: string
  full_name: string
  student_code: string | null
  class_label: string | null
  email: string | null
  created_at: string
}

const STUDENTS_KEY = ['teacher', 'students'] as const

export function useStudents() {
  return useQuery({
    queryKey: STUDENTS_KEY,
    queryFn: async (): Promise<Student[]> => {
      const { data, error } = await supabase.rpc('admin_list_students')
      if (error) throw new Error(error.message)
      return (data ?? []) as Student[]
    },
  })
}

function useStudentMutation<TInput, TResult>(mutationFn: (input: TInput) => Promise<TResult>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn,
    // Settled, not success: a bulk or two-step write can fail after part of it was saved.
    onSettled: () => qc.invalidateQueries({ queryKey: STUDENTS_KEY }),
  })
}

export const useAddStudent = () => useStudentMutation(api.createStudent)

export const useBulkAddStudents = () => useStudentMutation(api.bulkCreateStudents)

export const useUpdateStudent = () =>
  useStudentMutation(({ id, ...fields }: api.StudentFields & { id: string }) => api.updateStudent(id, fields))

export const useDeleteStudent = () => useStudentMutation(api.deleteStudent)

// email = null keeps the current login email and only sets a new password.
export const useSaveAccount = () =>
  useStudentMutation((input: { studentId: string; email: string | null; password: string | null }) => {
    if (input.email !== null) return api.setAccount(input.studentId, input.email, input.password)
    if (input.password !== null) return api.resetPassword(input.studentId, input.password)
    throw new Error('Không có gì để lưu.')
  })
