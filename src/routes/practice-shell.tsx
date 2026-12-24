import { BookMarked, GraduationCap, Headphones, History, House, Settings2 } from 'lucide-react'
import { Outlet } from 'react-router-dom'
import { AppShellLayout } from '@/components/app-shell/app-shell-layout'
import type { AppShellNavItem } from '@/components/app-shell/app-shell-nav'
import { useAccountRole } from '@/features/auth/use-account-role'
import { useSession } from '@/features/auth/use-session'
import { StudentAccountBlock } from '@/features/practice/components/student-account-block'
import { VocabCaptureProvider } from '@/features/vocab/capture/vocab-capture-provider'
import { STUDENT_BREADCRUMBS } from './student-breadcrumbs'

const NAV: AppShellNavItem[] = [
  { to: '/', label: 'Trang chủ', icon: House },
  { to: '/practice', label: 'Luyện tập thi', icon: GraduationCap },
  { to: '/dictation', label: 'Luyện nghe điền từ', icon: Headphones },
  { to: '/history', label: 'Lịch sử', icon: History },
  { to: '/vocab', label: 'Sổ từ vựng', icon: BookMarked },
]

const MANAGE_ITEM: AppShellNavItem = { to: '/teacher', label: 'Quản lý', icon: Settings2 }

export function PracticeShell() {
  const session = useSession()
  const account = useAccountRole(session.status === 'signed-in' ? session.userId : null)
  // Phase 5 opens the management area to teachers; until then only admins get past its gate.
  const isStaff = account.status === 'ready' && account.role === 'admin'

  return (
    <AppShellLayout
      nav={isStaff ? [...NAV, MANAGE_ITEM] : NAV}
      breadcrumbRoutes={STUDENT_BREADCRUMBS}
      account={<StudentAccountBlock />}
    >
      <VocabCaptureProvider>
        <Outlet />
      </VocabCaptureProvider>
    </AppShellLayout>
  )
}
