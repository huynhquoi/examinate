import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase-client'
import { ROSTER_KEY } from './use-students'

export type ClassRow = { id: string; name: string; teacherId: string; studentCount: number }

export type ClassProgressRow = {
  student_id: string
  full_name: string
  student_code: string | null
  email: string | null
  last_activity_at: string | null
  full_tests: number
  best_total: number | null
  latest_total: number | null
  part_attempts: number
  dictation_attempts: number
  study_answered: number
}

const WRITE_ERRORS: Record<string, string> = {
  '23503': 'Lớp còn học viên nên chưa xoá được. Chuyển hoặc xoá hết học viên trước.',
  '23505': 'Đã có lớp tên này.',
  '23514': 'Tên lớp không hợp lệ.',
}

export type ClassStats = { class_id: string; student_count: number; active_students: number; submissions: number }

type WriteResult = { data: unknown[] | null; error: { code: string; message: string } | null }

function assertSaved({ data, error }: WriteResult) {
  if (error) throw new Error(WRITE_ERRORS[error.code] ?? error.message)
  // RLS hides a row the caller may not write, which is 0 rows and not an error.
  if (data === null || data.length === 0) throw new Error('Lớp không tồn tại hoặc không phải lớp của bạn.')
}

export function useClasses() {
  return useQuery({
    queryKey: [...ROSTER_KEY, 'classes'],
    queryFn: async (): Promise<ClassRow[]> => {
      const { data, error } = await supabase
        .from('classes')
        .select('id, name, teacher_id, students(count)')
        .order('name')
        .overrideTypes<{ id: string; name: string; teacher_id: string; students: { count: number }[] }[], { merge: false }>()
      if (error) throw new Error(error.message)
      return data.map((c) => ({ id: c.id, name: c.name, teacherId: c.teacher_id, studentCount: c.students[0]?.count ?? 0 }))
    },
  })
}

export function useClassListStats() {
  return useQuery({
    queryKey: [...ROSTER_KEY, 'class-list-stats'],
    queryFn: async (): Promise<Map<string, ClassStats>> => {
      const { data, error } = await supabase.rpc('class_list_stats')
      if (error) throw new Error(error.message)
      return new Map(((data ?? []) as ClassStats[]).map((row) => [row.class_id, row]))
    },
  })
}

export function useClassProgress(classId: string) {
  return useQuery({
    queryKey: [...ROSTER_KEY, 'class-progress', classId],
    queryFn: async (): Promise<ClassProgressRow[]> => {
      const { data, error } = await supabase.rpc('class_progress', { p_class_id: classId })
      if (error) throw new Error(error.code === '42501' ? 'Lớp không tồn tại hoặc không phải lớp của bạn.' : error.message)
      return (data ?? []) as ClassProgressRow[]
    },
  })
}

function useClassMutation<TInput>(write: (input: TInput) => PromiseLike<WriteResult>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: TInput) => assertSaved(await write(input)),
    onSettled: () => qc.invalidateQueries({ queryKey: ROSTER_KEY }),
  })
}

export const useCreateClass = () =>
  useClassMutation((name: string) => supabase.from('classes').insert({ name }).select('id'))

export const useRenameClass = () =>
  useClassMutation(({ id, name }: { id: string; name: string }) =>
    supabase.from('classes').update({ name }).eq('id', id).select('id'),
  )

export const useDeleteClass = () =>
  useClassMutation((id: string) => supabase.from('classes').delete().eq('id', id).select('id'))
