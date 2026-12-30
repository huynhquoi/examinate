import { staffName, useStaffUsers } from '../people/use-people'
import { useIsAdmin } from '../staff-role'

// null for a teacher: every class on their screen is their own.
export function useTeacherName(): ((teacherId: string) => string) | null {
  const isAdmin = useIsAdmin()
  const staff = useStaffUsers(isAdmin)
  if (!isAdmin) return null
  const names = new Map((staff.data ?? []).map((u) => [u.user_id, staffName(u)]))
  return (teacherId) => names.get(teacherId) ?? (staff.isPending ? '…' : '—')
}
