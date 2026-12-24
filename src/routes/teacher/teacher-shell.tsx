import { BarChart3, FileText, School, Table2, Users, Wrench } from 'lucide-react'
import { Outlet } from 'react-router-dom'
import { AppShellLayout } from '@/components/app-shell/app-shell-layout'
import type { AppShellNavItem } from '@/components/app-shell/app-shell-nav'
import { TeacherAccountBlock } from '@/features/teacher/components/teacher-account-block'
import { useIsAdmin } from '@/features/teacher/staff-role'
import { TEACHER_BREADCRUMBS } from './teacher-breadcrumbs'

const CLASSES_ITEM: AppShellNavItem = { to: '/teacher/classes', label: 'Lớp học', icon: School }

const ADMIN_NAV: AppShellNavItem[] = [
  CLASSES_ITEM,
  { to: '/teacher/exams', label: 'Đề thi', icon: FileText },
  { to: '/teacher/students', label: 'Học viên', icon: Users },
  { to: '/teacher/practice', label: 'Luyện tập', icon: BarChart3 },
  { to: '/teacher/scores', label: 'Bảng điểm', icon: Table2 },
  { to: '/teacher/tools/pdf-cutter', label: 'Công cụ', icon: Wrench },
]

export function TeacherShell() {
  return (
    <AppShellLayout
      nav={useIsAdmin() ? ADMIN_NAV : [CLASSES_ITEM]}
      breadcrumbRoutes={TEACHER_BREADCRUMBS}
      account={<TeacherAccountBlock />}
    >
      <Outlet />
    </AppShellLayout>
  )
}
