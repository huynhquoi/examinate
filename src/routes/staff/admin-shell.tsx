import type { ReactNode } from 'react'
import { BarChart3, BookA, ClipboardList, FileText, GraduationCap, LayoutDashboard, School, Table2, Users, Wrench } from 'lucide-react'
import { AppShellLayout } from '@/components/app-shell/app-shell-layout'
import type { AppShellNavItem } from '@/components/app-shell/app-shell-nav'
import { AdminAccountBlock } from '@/features/teacher/components/admin-account-block'
import { ADMIN_BREADCRUMBS } from '../admin/admin-breadcrumbs'

const NAV: AppShellNavItem[] = [
  { to: '/admin', label: 'Tổng quan', icon: LayoutDashboard, end: true },
  { to: '/admin/exams', label: 'Đề thi', icon: FileText, group: 'Nội dung' },
  { to: '/admin/vocab-books', label: 'Sổ từ vựng', icon: BookA, group: 'Nội dung' },
  { to: '/admin/users', label: 'Người dùng', icon: Users, group: 'Người học' },
  { to: '/admin/classes', label: 'Lớp học', icon: School, group: 'Người học' },
  { to: '/admin/assignments', label: 'Bài giao', icon: ClipboardList, group: 'Người học' },
  { to: '/admin/practice', label: 'Luyện tập', icon: BarChart3, group: 'Phân tích' },
  { to: '/admin/scores', label: 'Quy đổi điểm', icon: Table2, group: 'Hệ thống' },
  { to: '/admin/tools/pdf-cutter', label: 'Công cụ', icon: Wrench, group: 'Hệ thống' },
  { to: '/', label: 'Xem trang học sinh', icon: GraduationCap, startsGroup: true },
]

export function AdminShell({ children }: { children: ReactNode }) {
  return (
    <AppShellLayout nav={NAV} breadcrumbRoutes={ADMIN_BREADCRUMBS} account={<AdminAccountBlock />}>
      {children}
    </AppShellLayout>
  )
}
