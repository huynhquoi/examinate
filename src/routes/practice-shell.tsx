import { BookMarked, GraduationCap, Headphones, History, House } from 'lucide-react'
import { Outlet } from 'react-router-dom'
import { AppShellLayout } from '@/components/app-shell/app-shell-layout'
import type { AppShellNavItem } from '@/components/app-shell/app-shell-nav'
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

export function PracticeShell() {
  return (
    <AppShellLayout
      nav={NAV}
      breadcrumbRoutes={STUDENT_BREADCRUMBS}
      account={<StudentAccountBlock />}
    >
      <VocabCaptureProvider>
        <Outlet />
      </VocabCaptureProvider>
    </AppShellLayout>
  )
}
