import { useAccountRole } from '@/features/auth/use-account-role'
import { useSession } from '@/features/auth/use-session'

export function useTeacherToolkitAvailable(): boolean {
  const session = useSession()
  const account = useAccountRole(session.status === 'signed-in' ? session.userId : null)
  return account.status === 'ready' && (account.role === 'admin' || account.role === 'teacher')
}
