import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { AppRole } from '@/features/auth/use-account-role'
import { supabase } from '@/lib/supabase-client'
import * as api from '../manage-users-api'
import { useIsAdmin } from '../staff-role'
import { classLabel, useClasses } from '../use-classes'
import { ROSTER_KEY, type StudentSummary } from '../use-students'
import type { TableState } from '../table/table-params'
import { NO_CLASS, type PeopleFilter } from './people-schema'
import type { PersonStatus } from './people-status'

export type Person = {
  user_id: string | null
  student_id: string | null
  full_name: string | null
  student_code: string | null
  email: string | null
  role: AppRole | null
  is_disabled: boolean
  is_orphan: boolean
  has_account: boolean
  status: PersonStatus
  class_id: string | null
  class_name: string | null
  class_count: number
  created_at: string
}

export type StaffUser = { user_id: string; email: string; full_name: string | null; is_disabled: boolean }

export type IssuedPassword = { name: string; email: string; password: string }

export type PeopleCounts = {
  students: number
  students_no_class: number
  students_no_account: number
  orphan_accounts: number
}

export const PEOPLE_PAGE_SIZE = 20
const STAFF_LIMIT = 200

export function usePeople({ q, page, sort, filters }: TableState<PeopleFilter>) {
  return useQuery({
    queryKey: [...ROSTER_KEY, 'people', q, filters.role, filters.status, filters.class, sort, page],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_people_list', {
        p_query: q,
        p_role: filters.role,
        p_status: filters.status,
        p_class_id: filters.class === NO_CLASS ? null : filters.class,
        p_no_class: filters.class === NO_CLASS,
        p_sort: sort,
        p_limit: PEOPLE_PAGE_SIZE,
        p_offset: (page - 1) * PEOPLE_PAGE_SIZE,
      })
      if (error) throw new Error(error.message)
      const rows = (data ?? []) as (Person & { total: number })[]
      return { people: rows as Person[], total: rows[0]?.total ?? 0 }
    },
  })
}

export function usePeopleCounts() {
  return useQuery({
    queryKey: [...ROSTER_KEY, 'people-counts'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_people_counts')
      if (error) throw new Error(error.message)
      return ((data ?? []) as PeopleCounts[])[0] ?? null
    },
  })
}

// Admins and teachers, to name or pick the owner of a class.
export function useStaffUsers(enabled: boolean) {
  return useQuery({
    queryKey: [...ROSTER_KEY, 'staff'],
    enabled,
    queryFn: async (): Promise<StaffUser[]> => {
      const { data, error } = await supabase.rpc('admin_list_users', {
        p_query: '',
        p_role: 'staff',
        p_limit: STAFF_LIMIT,
        p_offset: 0,
      })
      if (error) throw new Error(error.message)
      return (data ?? []) as StaffUser[]
    },
  })
}

export const staffName = (user: StaffUser) => user.full_name ?? user.email

export const personName = (person: Person) => person.full_name ?? person.email ?? '—'

// Teachers and admins also own a students row, for their own practice: it is never managed as a student.
export function studentOf(person: Person): StudentSummary | null {
  if (person.student_id === null || person.role === 'teacher' || person.role === 'admin') return null
  return {
    id: person.student_id,
    full_name: personName(person),
    student_code: person.student_code,
    email: person.email,
    class_id: person.class_id,
  }
}

// Only a complete student can be put in a class.
export const selectableId = (person: Person) =>
  person.role === 'student' && !person.is_orphan ? person.student_id : null

// Two teachers may each have a class with the same name, so an admin sees whose class it is.
export function useClassOptions() {
  const classes = useClasses()
  const staff = useStaffUsers(useIsAdmin())
  const names = new Map((staff.data ?? []).map((u) => [u.user_id, staffName(u)]))
  return {
    error: classes.error,
    options: classes.data?.map((c) => {
      const teacher = names.get(c.teacherId)
      const label = teacher === undefined ? classLabel(c) : `${classLabel(c)} (${teacher})`
      return { id: c.id, ended: c.endedAt !== null, label }
    }),
  }
}

function useUserMutation<TInput, TResult>(mutationFn: (input: TInput) => Promise<TResult>) {
  const qc = useQueryClient()
  return useMutation({ mutationFn, onSettled: () => void qc.invalidateQueries({ queryKey: ROSTER_KEY }) })
}

export const useCreateTeacher = () => useUserMutation(api.createTeacher)
export const useUpdateUser = () => useUserMutation(api.updateUser)
export const useReassignClass = () => useUserMutation(api.reassignClass)
export const useMoveStudents = () =>
  useUserMutation((input: { studentIds: string[]; classId: string }) => api.moveStudents(input.studentIds, input.classId))
