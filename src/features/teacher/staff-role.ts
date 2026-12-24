import { createContext, useContext } from 'react'
import type { AppRole } from '@/features/auth/use-account-role'

export type StaffRole = Exclude<AppRole, 'student'>

export const StaffRoleContext = createContext<StaffRole | null>(null)

export function useIsAdmin(): boolean {
  return useContext(StaffRoleContext) === 'admin'
}

// Prefix of the class and student screens for the current role.
export const useManageBase = () => (useIsAdmin() ? '/admin' : '')
