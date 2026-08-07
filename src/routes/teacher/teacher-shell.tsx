/**
 * Khung chung của các trang GV: nav + đăng xuất.
 *
 * Bốn mục nav — Đề, Học sinh, Bảng quy đổi điểm, Công cụ. Không có dashboard, không
 * có trang tổng quan: GV này dạy một lớp, mở trang lên là để làm đúng một việc (YAGNI).
 */
import { NavLink, Outlet } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { signOut, useTeacherSession } from '@/features/teacher/use-teacher-session'

const NAV = [
  { to: '/teacher/exams', label: 'Đề thi' },
  { to: '/teacher/students', label: 'Học sinh' },
  { to: '/teacher/scores', label: 'Bảng điểm' },
  { to: '/teacher/tools/pdf-cutter', label: 'Công cụ' },
]

export function TeacherShell() {
  const session = useTeacherSession()

  return (
    <div className="min-h-svh">
      <header className="border-border bg-background/95 sticky top-0 z-10 border-b backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 p-3 sm:p-4">
          <nav className="flex gap-1">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:bg-accent',
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-3">
            {session.status === 'signed-in' && (
              <span className="text-muted-foreground hidden text-xs sm:inline">
                {session.email}
              </span>
            )}
            <button
              type="button"
              onClick={() => void signOut()}
              className="border-border hover:bg-accent rounded-lg border px-3 py-1.5 text-sm font-medium"
            >
              Đăng xuất
            </button>
          </div>
        </div>
      </header>

      {/*
        KHÔNG kẹp bề rộng ở đây — mỗi trang tự quyết. Trang sửa đề cần 90vw để chia
        hai cột như trang thi; kẹp ở shell thì `max-w-[90vw]` của nó vô tác dụng và
        không có gì báo.
      */}
      <main className="p-3 sm:p-4">
        <Outlet />
      </main>
    </div>
  )
}
