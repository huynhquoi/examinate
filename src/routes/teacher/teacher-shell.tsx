import { BarChart3, FileText, Table2, Users, Wrench } from 'lucide-react'
import { Outlet } from 'react-router-dom'
import { AppShellLayout } from '@/components/app-shell/app-shell-layout'
import type { AppShellNavItem } from '@/components/app-shell/app-shell-nav'
import { TeacherAccountBlock } from '@/features/teacher/components/teacher-account-block'
import { TEACHER_BREADCRUMBS } from './teacher-breadcrumbs'

const NAV: AppShellNavItem[] = [
  { to: '/teacher/exams', label: 'Đề thi', icon: FileText },
  { to: '/teacher/students', label: 'Học sinh', icon: Users },
  { to: '/teacher/practice', label: 'Luyện tập', icon: BarChart3 },
  { to: '/teacher/scores', label: 'Bảng điểm', icon: Table2 },
  { to: '/teacher/tools/pdf-cutter', label: 'Công cụ', icon: Wrench },
]

export function TeacherShell() {
  return (
    <AppShellLayout
      nav={NAV}
      breadcrumbRoutes={TEACHER_BREADCRUMBS}
      account={<TeacherAccountBlock />}
    >
      <Outlet />
    </AppShellLayout>
  )
}
