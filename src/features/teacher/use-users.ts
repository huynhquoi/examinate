import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { AppRole } from '@/features/auth/use-account-role'
import { supabase } from '@/lib/supabase-client'
import * as api from './manage-users-api'
import { ROSTER_KEY } from './use-students'

export type UserRow = {
  user_id: string
  email: string
  full_name: string | null
  role: AppRole | null
  is_disabled: boolean
  is_orphan: boolean
  class_name: string | null
  class_count: number
  created_at: string
}

export type UserFilter = AppRole | 'staff' | 'orphan' | null

export const USERS_PAGE_SIZE = 50
const STAFF_LIMIT = 200

async function listUsers(query: string, role: UserFilter, limit: number, offset: number) {
  const { data, error } = await supabase.rpc('admin_list_users', {
    p_query: query,
    p_role: role,
    p_limit: limit,
    p_offset: offset,
  })
  if (error) throw new Error(error.message)
  const rows = (data ?? []) as (UserRow & { total: number })[]
  return { users: rows as UserRow[], total: rows[0]?.total ?? 0 }
}

export function useUsers(query: string, role: UserFilter, page: number) {
  return useQuery({
    queryKey: [...ROSTER_KEY, 'users', query, role, page],
    queryFn: () => listUsers(query, role, USERS_PAGE_SIZE, (page - 1) * USERS_PAGE_SIZE),
    placeholderData: keepPreviousData,
  })
}

// Admins and teachers, to name or pick the owner of a class.
export function useStaffUsers(enabled: boolean) {
  return useQuery({
    queryKey: [...ROSTER_KEY, 'staff'],
    enabled,
    queryFn: async () => (await listUsers('', 'staff', STAFF_LIMIT, 0)).users,
  })
}

export const staffName = (user: UserRow) => user.full_name ?? user.email

function useUserMutation<TInput, TResult>(mutationFn: (input: TInput) => Promise<TResult>) {
  const qc = useQueryClient()
  return useMutation({ mutationFn, onSettled: () => void qc.invalidateQueries({ queryKey: ROSTER_KEY }) })
}

export const useCreateTeacher = () => useUserMutation(api.createTeacher)
export const useUpdateUser = () => useUserMutation(api.updateUser)
export const useReassignClass = () => useUserMutation(api.reassignClass)
