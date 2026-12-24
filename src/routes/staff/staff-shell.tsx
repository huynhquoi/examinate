import type { ReactNode } from 'react'
import { BarChart3, FileText, School, Table2, UserCog, Users, Wrench } from 'lucide-react'
import { AppShellLayout } from '@/components/app-shell/app-shell-layout'
import type { AppShellNavItem } from '@/components/app-shell/app-shell-nav'
import { TeacherAccountBlock } from '@/features/teacher/components/teacher-account-block'
import { useIsAdmin } from '@/features/teacher/staff-role'
import { ADMIN_BREADCRUMBS } from '../admin/admin-breadcrumbs'
import { TEACHER_BREADCRUMBS } from '../teacher/teacher-breadcrumbs'

const TEACHER_NAV: AppShellNavItem[] = [{ to: '/teacher/classes', label: 'Lớp học', icon: School }]

const ADMIN_NAV: AppShellNavItem[] = [
  ...TEACHER_NAV,
  { to: '/admin/students', label: 'Học viên', icon: Users },
  { to: '/admin/users', label: 'Người dùng', icon: UserCog },
  { to: '/admin/exams', label: 'Đề thi', icon: FileText },
  { to: '/admin/practice', label: 'Luyện tập', icon: BarChart3 },
  { to: '/admin/scores', label: 'Bảng điểm', icon: Table2 },
  { to: '/admin/tools/pdf-cutter', label: 'Công cụ', icon: Wrench },
]

const BREADCRUMBS = [...TEACHER_BREADCRUMBS, ...ADMIN_BREADCRUMBS]

export function StaffShell({ children }: { children: ReactNode }) {
  return (
    <AppShellLayout
      nav={useIsAdmin() ? ADMIN_NAV : TEACHER_NAV}
      breadcrumbRoutes={BREADCRUMBS}
      account={<TeacherAccountBlock />}
    >
      {children}
    </AppShellLayout>
  )
}
