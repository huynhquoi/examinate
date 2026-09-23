/**
 * Cấu hình mỏng cho khung trang chung HS — layout thật DÙNG CHUNG với
 * `teacher-shell.tsx` ở `src/components/app-shell/` (phase 03). Import TĨNH từ
 * `main.tsx` — layout PHẢI presentational thuần, không kéo TanStack/
 * `features/teacher/*` vào bundle học sinh (`verify:student-bundle` canh việc này).
 *
 * Tính năng thu gọn sidebar (bản trước) đã BỎ (Q3, `plan.md`): sidebar 220px cố
 * định, mobile dùng drawer (`app-shell-layout.tsx`). Key cũ `examinate:practice-
 * sidebar-collapsed` trong localStorage của học sinh cũ vô hại, không cần dọn.
 */
import { GraduationCap, Headphones, History } from 'lucide-react'
import { Outlet } from 'react-router-dom'
import { AppShellLayout } from '@/components/app-shell/app-shell-layout'
import type { AppShellNavItem } from '@/components/app-shell/app-shell-nav'
import { StudentAccountBlock } from '@/features/practice/components/student-account-block'
import { STUDENT_BREADCRUMBS } from './student-breadcrumbs'

const NAV: AppShellNavItem[] = [
  { to: '/practice', label: 'Luyện tập thi', icon: GraduationCap },
  { to: '/dictation', label: 'Luyện nghe điền từ', icon: Headphones },
  { to: '/history', label: 'Lịch sử', icon: History },
]

export function PracticeShell() {
  return (
    <AppShellLayout
      nav={NAV}
      breadcrumbRoutes={STUDENT_BREADCRUMBS}
      account={<StudentAccountBlock />}
    >
      <Outlet />
    </AppShellLayout>
  )
}
