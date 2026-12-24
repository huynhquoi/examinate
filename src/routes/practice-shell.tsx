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

const MANAGE_HOME = { admin: '/admin/exams', teacher: '/teacher/classes' } as const

export function PracticeShell() {
  const session = useSession()
  const account = useAccountRole(session.status === 'signed-in' ? session.userId : null)
  const role = account.status === 'ready' ? account.role : null
  const nav: AppShellNavItem[] =
    role === 'admin' || role === 'teacher'
      ? [...NAV, { to: MANAGE_HOME[role], label: 'Quản lý', icon: Settings2 }]
      : NAV

  return (
    <AppShellLayout
      nav={nav}
      breadcrumbRoutes={STUDENT_BREADCRUMBS}
      account={<StudentAccountBlock />}
    >
      <VocabCaptureProvider>
        <Outlet />
      </VocabCaptureProvider>
    </AppShellLayout>
  )
}
