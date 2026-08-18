/**
 * Khung chung của shell học sinh: sidebar + `<Outlet/>`. Mirror `TeacherShell`,
 * nhưng dọc thay vì thanh ngang trên cùng — hai mục thì cột dọc đọc rõ hơn
 * thanh ngang.
 *
 * Không nút đăng xuất, không hiện tên học sinh: shell không có nguồn dữ liệu
 * tên (gate không gọi `practiceHub`; tên nằm trong payload hub, bên trong
 * `/practice`/`/dictation`).
 */
import { NavLink, Outlet } from 'react-router-dom'
import { cn } from '@/lib/utils'

const NAV = [
  { to: '/practice', label: 'Luyện tập thi' },
  { to: '/dictation', label: 'Luyện nghe điền từ' },
]

export function PracticeShell() {
  return (
    <div className="flex min-h-svh flex-col sm:flex-row">
      <nav
        className={cn(
          // Mobile: hàng ngang cuộn được, viền dưới.
          'border-border bg-background flex gap-1 overflow-x-auto border-b p-3',
          // Từ `sm`: cột dọc cố định, viền phải.
          'sm:w-52 sm:flex-col sm:overflow-visible sm:border-r sm:border-b-0 sm:p-4',
        )}
      >
        {NAV.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              cn(
                'rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors',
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

      {/*
        KHÔNG kẹp `max-w` ở đây — cùng lý do `TeacherShell`: mỗi trang tự quyết
        bề rộng. `/practice` đã tự kẹp `max-w-3xl`/`max-w-md` ở từng màn.
      */}
      <main className="flex-1">
        <Outlet />
      </main>
    </div>
  )
}
