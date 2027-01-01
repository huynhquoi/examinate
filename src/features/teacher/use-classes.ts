import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase-client'
import type { AssignmentKind } from './assignments/assignment-status'
import { removeFromClass } from './manage-users-api'
import { ROSTER_KEY } from './use-students'

export type ClassRow = {
  id: string
  name: string
  teacherId: string
  studentCount: number
  endedAt: string | null
  // YYYY-MM-DD
  startsOn: string | null
  endsOn: string | null
  plannedSessions: number | null
}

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
  overdue_assignments: number
  active_days_7: number
  previous_total: number | null
  target_total: number | null
  assignments_done: number
  assignments_total: number
}

const WRITE_ERRORS: Record<string, string> = {
  '23503': 'Lớp còn học viên, đã có buổi điểm danh hoặc đã ghi khoản học phí nên không xoá được. Nếu khoá đã xong, hãy chọn "Kết thúc lớp".',
  '23505': 'Đã có lớp tên này.',
  '23514': 'Tên lớp không hợp lệ.',
}

export type ClassStats = {
  class_id: string
  student_count: number
  active_students: number
  submissions: number
  inactive_students: number
  due_soon: number
  overdue_students: number
}

export type ClassOverviewAssignment = {
  id: string
  kind: AssignmentKind
  name: string
  parts: number[] | null
  newWords: number | null
  dueAt: string
  finished: number
}

export type ClassOverview = {
  students: number
  active: number
  inactive: number
  noAccount: number
  submissions: number
  openAssignments: number
  overdue: number
  assignments: ClassOverviewAssignment[]
}

export const classLabel = (c: ClassRow) => (c.endedAt === null ? c.name : `${c.name} (đã kết thúc)`)

const NOT_YOUR_CLASS = 'Lớp không tồn tại hoặc không phải lớp của bạn.'

type WriteResult = { data: unknown[] | null; error: { code: string; message: string } | null }

function assertSaved({ data, error }: WriteResult) {
  if (error) throw new Error(WRITE_ERRORS[error.code] ?? error.message)
  // RLS hides a row the caller may not write, which is 0 rows and not an error.
  if (data === null || data.length === 0) throw new Error(NOT_YOUR_CLASS)
}

export function useClasses() {
  return useQuery({
    queryKey: [...ROSTER_KEY, 'classes'],
    queryFn: async (): Promise<ClassRow[]> => {
      const { data, error } = await supabase
        .from('classes')
        .select('id, name, teacher_id, ended_at, starts_on, ends_on, planned_sessions, students(count)')
        .order('name')
        .overrideTypes<
          {
            id: string
            name: string
            teacher_id: string
            ended_at: string | null
            starts_on: string | null
            ends_on: string | null
            planned_sessions: number | null
            students: { count: number }[]
          }[],
          { merge: false }
        >()
      if (error) throw new Error(error.message)
      return data.map((c) => ({
        id: c.id,
        name: c.name,
        teacherId: c.teacher_id,
        studentCount: c.students[0]?.count ?? 0,
        endedAt: c.ended_at,
        startsOn: c.starts_on,
        endsOn: c.ends_on,
        plannedSessions: c.planned_sessions,
      }))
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
      if (error) throw new Error(error.code === '42501' ? NOT_YOUR_CLASS : error.message)
      return (data ?? []) as ClassProgressRow[]
    },
  })
}

export function useClassOverview(classId: string) {
  return useQuery({
    queryKey: [...ROSTER_KEY, 'class-overview', classId],
    queryFn: async (): Promise<ClassOverview> => {
      const { data, error } = await supabase.rpc('class_overview', { p_class_id: classId })
      if (error) throw new Error(error.code === '42501' ? NOT_YOUR_CLASS : error.message)
      return data as ClassOverview
    },
    refetchOnMount: 'always',
  })
}

function useClassMutation<TInput>(write: (input: TInput) => PromiseLike<WriteResult>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: TInput) => assertSaved(await write(input)),
    onSettled: () => void qc.invalidateQueries({ queryKey: ROSTER_KEY }),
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

export function useSetClassEnded() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ended }: { id: string; ended: boolean }) => {
      const { error } = await supabase.rpc('class_set_ended', { p_class_id: id, p_ended: ended })
      if (error) throw new Error(error.code === '42501' ? NOT_YOUR_CLASS : error.message)
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: ROSTER_KEY }),
  })
}

export function useRemoveFromClass() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: { classId: string; studentIds: string[] }) => removeFromClass(input.classId, input.studentIds),
    onSettled: () => void qc.invalidateQueries({ queryKey: ROSTER_KEY }),
  })
}
