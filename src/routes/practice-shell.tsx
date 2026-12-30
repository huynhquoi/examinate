import { lazy, Suspense, useEffect, type ComponentType } from 'react'
import { BookMarked, GraduationCap, Headphones, History, House, School, Settings2 } from 'lucide-react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { AppShellLayout } from '@/components/app-shell/app-shell-layout'
import type { AppShellNavItem } from '@/components/app-shell/app-shell-nav'
import { useAccountRole } from '@/features/auth/use-account-role'
import { takeFreshLogin, useSession } from '@/features/auth/use-session'
import { NotificationBell } from '@/features/notifications/notification-bell'
import { StudentAccountBlock } from '@/features/practice/components/student-account-block'
import { VocabCaptureProvider } from '@/features/vocab/capture/vocab-capture-provider'
import { TEACHER_BREADCRUMBS } from './class-breadcrumbs'
import { STUDENT_BREADCRUMBS } from './student-breadcrumbs'

type PopupModule = { default: ComponentType<{ userId: string }> }

// Loaded for teachers only, so it adds nothing to a student's download. A failed load drops the reminder, not the page.
const AttendancePopup = lazy(() =>
  import('@/features/attendance/attendance-popup')
    .then((module): PopupModule => ({ default: module.AttendancePopup }))
    .catch((): PopupModule => ({ default: () => null })),
)

const NAV: AppShellNavItem[] = [
  { to: '/', label: 'Trang chủ', icon: House },
  { to: '/practice', label: 'Luyện tập thi', icon: GraduationCap },
  { to: '/dictation', label: 'Luyện nghe điền từ', icon: Headphones },
  { to: '/history', label: 'Lịch sử', icon: History },
  { to: '/vocab', label: 'Sổ từ vựng', icon: BookMarked },
]
const NAV_BY_ROLE = {
  student: NAV,
  teacher: [...NAV, { to: '/classes', label: 'Quản lý lớp học', icon: School, startsGroup: true }],
  admin: [...NAV, { to: '/admin', label: 'Khu quản trị', icon: Settings2, startsGroup: true }],
}
const BREADCRUMBS = [...STUDENT_BREADCRUMBS, ...TEACHER_BREADCRUMBS]

export function PracticeShell() {
  const session = useSession()
  const account = useAccountRole(session.status === 'signed-in' ? session.userId : null)
  const role = account.status === 'ready' ? account.role : null
  const { pathname } = useLocation()
  const navigate = useNavigate()

  // The admin lands on /admin after a login, but can still open / on purpose.
  useEffect(() => {
    if (account.status !== 'ready' || !takeFreshLogin()) return
    if (role === 'admin' && pathname === '/') navigate('/admin', { replace: true })
  }, [account.status, role, pathname, navigate])

  return (
    <AppShellLayout
      nav={NAV_BY_ROLE[role ?? 'student']}
      breadcrumbRoutes={BREADCRUMBS}
      bell={session.status === 'signed-in' && role && <NotificationBell key={session.userId} role={role} />}
      account={<StudentAccountBlock />}
    >
      <Outlet />
      {session.status === 'signed-in' && role === 'teacher' && (
        <Suspense fallback={null}>
          <AttendancePopup key={session.userId} userId={session.userId} />
        </Suspense>
      )}
    </AppShellLayout>
  )
}

// Student screens only: a teacher reading a student's attempt must not save words from it.
export function VocabCaptureLayout() {
  return (
    <VocabCaptureProvider>
      <Outlet />
    </VocabCaptureProvider>
  )
}
