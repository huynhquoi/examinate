import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase-client'
import type { ParsedStudent } from './parse-student-lines'

export type Student = {
  id: string
  full_name: string
  student_code: string | null
  class_label: string | null
  created_at: string
}

const STUDENTS_KEY = ['teacher', 'students'] as const

export function useStudents() {
  return useQuery({
    queryKey: STUDENTS_KEY,
    queryFn: async (): Promise<Student[]> => {
      const { data, error } = await supabase
        .from('students')
        .select('id, full_name, student_code, class_label, created_at')
        .order('full_name')
      if (error) throw new Error(error.message)
      return (data ?? []) as Student[]
    },
  })
}

export function useAddStudent() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      fullName: string
      studentCode: string | null
      classLabel: string | null
    }) => {
      const { data: auth } = await supabase.auth.getUser()
      const userId = auth.user?.id
      if (!userId) throw new Error('Chưa đăng nhập.')

      const { error } = await supabase.from('students').insert({
        full_name: input.fullName,
        student_code: input.studentCode,
        class_label: input.classLabel,
        created_by: userId,
      })
      if (error) throw new Error(error.message)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: STUDENTS_KEY }),
  })
}

export function useBulkAddStudents() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (students: ParsedStudent[]): Promise<number> => {
      if (students.length === 0) return 0
      const { data: auth } = await supabase.auth.getUser()
      const userId = auth.user?.id
      if (!userId) throw new Error('Chưa đăng nhập.')

      const { error } = await supabase.from('students').insert(
        students.map((s) => ({
          full_name: s.fullName,
          student_code: s.studentCode,
          class_label: s.classLabel,
          created_by: userId,
        })),
      )
      if (error) throw new Error(error.message)
      return students.length
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: STUDENTS_KEY }),
  })
}

export function useUpdateStudent() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      id: string
      fullName: string
      studentCode: string | null
      classLabel: string | null
    }) => {
      const { error } = await supabase
        .from('students')
        .update({
          full_name: input.fullName,
          student_code: input.studentCode,
          class_label: input.classLabel,
        })
        .eq('id', input.id)
      if (error) throw new Error(error.message)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: STUDENTS_KEY }),
  })
}

export function useDeleteStudent() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      // Cascades to all of the student's attempts; callers must confirm with the teacher first.
      const { error } = await supabase.from('students').delete().eq('id', id)
      if (error) throw new Error(error.message)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: STUDENTS_KEY }),
  })
}
