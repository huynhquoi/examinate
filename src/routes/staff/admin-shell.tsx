import type { ReactNode } from 'react'
import { BarChart3, BookA, FileText, GraduationCap, School, Table2, UserCog, Users, Wrench } from 'lucide-react'
import { AppShellLayout } from '@/components/app-shell/app-shell-layout'
import type { AppShellNavItem } from '@/components/app-shell/app-shell-nav'
import { AdminAccountBlock } from '@/features/teacher/components/admin-account-block'
import { ADMIN_BREADCRUMBS } from '../admin/admin-breadcrumbs'

const NAV: AppShellNavItem[] = [
  { to: '/admin/exams', label: 'Đề thi', icon: FileText },
  { to: '/admin/vocab-books', label: 'Sổ từ vựng', icon: BookA },
  { to: '/admin/users', label: 'Người dùng', icon: UserCog },
  { to: '/admin/students', label: 'Học viên', icon: Users },
  { to: '/admin/classes', label: 'Lớp học', icon: School },
  { to: '/admin/practice', label: 'Luyện tập', icon: BarChart3 },
  { to: '/admin/scores', label: 'Bảng điểm', icon: Table2 },
  { to: '/admin/tools/pdf-cutter', label: 'Công cụ', icon: Wrench },
  { to: '/', label: 'Xem trang học sinh', icon: GraduationCap, startsGroup: true },
]

export function AdminShell({ children }: { children: ReactNode }) {
  return (
    <AppShellLayout nav={NAV} breadcrumbRoutes={ADMIN_BREADCRUMBS} account={<AdminAccountBlock />}>
      {children}
    </AppShellLayout>
  )
}
