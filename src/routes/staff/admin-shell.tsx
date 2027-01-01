import type { ReactNode } from 'react'
import { BarChart3, BookA, ClipboardList, FileText, GraduationCap, LayoutDashboard, School, Table2, Users, Wallet, Wrench } from 'lucide-react'
import { AppShellLayout } from '@/components/app-shell/app-shell-layout'
import type { AppShellNavItem } from '@/components/app-shell/app-shell-nav'
import { useSession } from '@/features/auth/use-session'
import { NotificationBell } from '@/features/notifications/notification-bell'
import { AdminAccountBlock } from '@/features/teacher/components/admin-account-block'
import { ADMIN_BREADCRUMBS } from '../admin/admin-breadcrumbs'

const NAV: AppShellNavItem[] = [
  { to: '/admin', label: 'Tổng quan', icon: LayoutDashboard, end: true },
  { to: '/admin/exams', label: 'Đề thi', icon: FileText, group: 'Nội dung' },
  { to: '/admin/vocab-books', label: 'Sổ từ vựng', icon: BookA, group: 'Nội dung' },
  { to: '/admin/users', label: 'Người dùng', icon: Users, group: 'Đào tạo' },
  { to: '/admin/classes', label: 'Lớp học', icon: School, group: 'Đào tạo' },
  { to: '/admin/assignments', label: 'Bài giao', icon: ClipboardList, group: 'Đào tạo' },
  { to: '/admin/tuition', label: 'Học phí', icon: Wallet, group: 'Đào tạo' },
  { to: '/admin/practice', label: 'Học tập', icon: BarChart3, group: 'Phân tích' },
  { to: '/admin/scores', label: 'Quy đổi điểm', icon: Table2, group: 'Hệ thống' },
  { to: '/admin/tools/pdf-cutter', label: 'Công cụ', icon: Wrench, group: 'Hệ thống' },
  { to: '/', label: 'Trang học viên', icon: GraduationCap, startsGroup: true },
]

export function AdminShell({ children }: { children: ReactNode }) {
  const session = useSession()
  return (
    <AppShellLayout
      nav={NAV}
      breadcrumbRoutes={ADMIN_BREADCRUMBS}
      bell={session.status === 'signed-in' && <NotificationBell key={session.userId} role="admin" />}
      account={<AdminAccountBlock />}
    >
      {children}
    </AppShellLayout>
  )
}
