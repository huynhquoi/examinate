/**
 * Khung chung của các trang GV: nav + đăng xuất.
 *
 * Năm mục nav — Đề, Học sinh, Luyện tập (dashboard thống kê luyện tập toàn hệ thống,
 * Phase 03 của `plans/260820-2236-luyen-tap-dashboard-lich-su/`), Bảng quy đổi điểm,
 * Công cụ.
 *
 * Thanh ngang sticky (khác `practice-shell.tsx` — cột dọc), cùng công thức active state
 * `primary-soft` với phase 02 (`design-usage.md`).
 */
import { BarChart3, FileText, LogOut, Table2, Users, Wrench } from 'lucide-react'
import { NavLink, Outlet } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { signOut, useTeacherSession } from '@/features/teacher/use-teacher-session'

const NAV = [
  { to: '/teacher/exams', label: 'Đề thi', icon: FileText },
  { to: '/teacher/students', label: 'Học sinh', icon: Users },
  { to: '/teacher/practice', label: 'Luyện tập', icon: BarChart3 },
  { to: '/teacher/scores', label: 'Bảng điểm', icon: Table2 },
  { to: '/teacher/tools/pdf-cutter', label: 'Công cụ', icon: Wrench },
]

export function TeacherShell() {
  const session = useTeacherSession()

  return (
    <div className="min-h-svh">
      <header className="sticky top-0 z-10 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 p-4">
          <nav className="flex gap-1">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-1.5 rounded-lg border border-transparent px-3 py-1.5 text-sm font-medium transition-colors',
                    isActive
                      ? 'border-primary-soft-border bg-primary-soft text-primary-soft-foreground'
                      : 'text-muted-foreground hover:bg-accent',
                  )
                }
              >
                <item.icon className="size-4" />
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            {session.status === 'signed-in' && (
              <span className="hidden text-sm text-muted-foreground sm:inline">
                {session.email}
              </span>
            )}
            <Button type="button" variant="outline" size="sm" onClick={() => void signOut()}>
              <LogOut />
              Đăng xuất
            </Button>
          </div>
        </div>
      </header>

      {/*
        KHÔNG kẹp bề rộng ở đây — mỗi trang tự quyết. Trang sửa đề cần 90vw để chia
        hai cột như trang thi; kẹp ở shell thì `max-w-[90vw]` của nó vô tác dụng và
        không có gì báo.
      */}
      <main className="p-4">
        <Outlet />
      </main>
    </div>
  )
}
