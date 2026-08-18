/**
 * Khung chung của shell học sinh: sidebar + `<Outlet/>`. Mirror `TeacherShell`,
 * nhưng dọc thay vì thanh ngang trên cùng — hai mục thì cột dọc đọc rõ hơn
 * thanh ngang.
 *
 * Không nút đăng xuất. Tên học sinh: gate (`RequireIdentity`) không gọi
 * `practiceHub` (chỉ kiểm có token, xem `use-identity-gate.ts`), nên shell tự gọi
 * MỘT LẦN, RIÊNG, chỉ để lấy tên hiển thị — KHÔNG chia sẻ state với máy trạng thái
 * của `/practice`/`/dictation` (cố ý, để không đụng `use-practice-identity.ts` /
 * `use-dictation-flow.ts`). Lỗi ở đây (token chết, mất mạng) bỏ qua lặng lẽ: đây
 * chỉ là hiển thị trang trí, `/practice`/`/dictation` tự lo định danh lại qua
 * đường riêng của nó nếu token thật sự chết.
 *
 * KHÔNG lưu tên vào localStorage (tên là credential — `practice-identity-store.ts`)
 * — chỉ giữ trong state React, mất khi F5, tự tải lại từ server.
 *
 * Thu gọn sidebar chỉ áp dụng desktop (`sm:` trở lên) — mobile là thanh ngang cuộn
 * được, "thu gọn" một thanh ngang không có ý nghĩa rõ ràng nên giữ nguyên hành vi cũ.
 */
import { useEffect, useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { GraduationCap, Headphones, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { safeLocalStorage } from '@/features/exam/use-answer-store'
import { practiceHub } from '@/features/practice/practice-api'
import { readIdentityToken } from '@/features/practice/practice-identity-store'
import { cn } from '@/lib/utils'

const NAV = [
  {
    to: '/practice',
    label: 'Luyện tập thi',
    icon: GraduationCap,
    badgeLabel: 'Thi',
    badgeVariant: 'listening' as const,
  },
  {
    to: '/dictation',
    label: 'Luyện nghe điền từ',
    icon: Headphones,
    badgeLabel: 'Nghe',
    badgeVariant: 'reading' as const,
  },
]

const COLLAPSE_KEY = 'examinate:practice-sidebar-collapsed'

function readCollapsed(): boolean {
  const store = safeLocalStorage()
  if (!store) return false
  try {
    return store.getItem(COLLAPSE_KEY) === '1'
  } catch {
    return false
  }
}

function saveCollapsed(value: boolean): void {
  const store = safeLocalStorage()
  if (!store) return
  try {
    store.setItem(COLLAPSE_KEY, value ? '1' : '0')
  } catch {
    // Chỉ là tuỳ chọn hiển thị — bỏ qua nếu không ghi được (quota đầy, riêng tư).
  }
}

function hashString(value: string): number {
  let hash = 0
  for (let i = 0; i < value.length; i++) {
    hash = (hash << 5) - hash + value.charCodeAt(i)
    hash |= 0
  }
  return Math.abs(hash)
}

/**
 * Chữ cái đầu của TỪ CUỐI trong tên (tên gọi hằng ngày, "Nguyễn Văn An" → "A") —
 * phân biệt tốt hơn lấy họ, vì một lớp thường trùng khá nhiều họ "Nguyễn".
 */
function avatarInitial(name: string): string {
  const words = name.trim().split(/\s+/)
  const last = words[words.length - 1] ?? ''
  return last.charAt(0).toUpperCase() || '?'
}

/** Màu suy từ tên, kiểu avatar chữ cái của Google — cùng tên luôn ra cùng màu. */
function avatarColor(name: string): string {
  const hue = hashString(name) % 360
  return `hsl(${hue} 55% 45%)`
}

function useShellStudentName(): string | null {
  const [name, setName] = useState<string | null>(null)

  useEffect(() => {
    const token = readIdentityToken()
    if (token === null) return
    let cancelled = false
    practiceHub(token)
      .then((hub) => {
        if (!cancelled) setName(hub.studentName)
      })
      .catch(() => {
        // Trang trí thuần tuý — im lặng bỏ qua, không tự ý xử lý token chết ở đây.
      })
    return () => {
      cancelled = true
    }
  }, [])

  return name
}

export function PracticeShell() {
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const studentName = useShellStudentName()

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev
      saveCollapsed(next)
      return next
    })
  }

  return (
    <div className="flex min-h-svh flex-col sm:flex-row">
      <nav
        className={cn(
          // Mobile: hàng ngang cuộn được, viền dưới — không đổi theo `collapsed`.
          'border-border bg-background flex gap-1 overflow-x-auto border-b p-4',
          // Từ `sm`: cột dọc cố định, viền phải, bề rộng đổi theo `collapsed`.
          'sm:flex-col sm:overflow-visible sm:border-r sm:border-b-0 sm:p-4',
          'sm:transition-[width] sm:duration-200',
          collapsed ? 'sm:w-18' : 'sm:w-56',
        )}
      >
        <button
          type="button"
          onClick={toggleCollapsed}
          aria-label={collapsed ? 'Mở rộng menu' : 'Thu gọn menu'}
          className={cn(
            'text-muted-foreground hover:bg-accent hover:text-foreground hidden shrink-0 rounded-lg p-1.5 transition-colors sm:flex sm:mb-2',
            collapsed ? 'sm:justify-center' : 'sm:justify-end',
          )}
        >
          {collapsed ? <PanelLeftOpen className="size-5" /> : <PanelLeftClose className="size-5" />}
        </button>

        {NAV.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.to}
              to={item.to}
              title={collapsed ? item.label : undefined}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors',
                  collapsed && 'sm:justify-center sm:px-2',
                  isActive
                    ? 'border-primary-soft-border bg-primary-soft text-primary-soft-foreground'
                    : 'border-transparent text-muted-foreground hover:bg-accent',
                )
              }
            >
              <Icon className="size-5 shrink-0" />
              <span className={cn(collapsed && 'sm:hidden')}>{item.label}</span>
              <Badge variant={item.badgeVariant} className={cn('ml-auto', collapsed && 'sm:hidden')}>
                {item.badgeLabel}
              </Badge>
            </NavLink>
          )
        })}

        {studentName !== null && (
          <div
            className={cn(
              'border-border mt-1 flex items-center gap-2 border-t pt-3 sm:mt-auto',
              collapsed && 'sm:justify-center',
            )}
            title={studentName}
          >
            <div
              className="flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white"
              style={{ backgroundColor: avatarColor(studentName) }}
              aria-hidden="true"
            >
              {avatarInitial(studentName)}
            </div>
            <span className={cn('truncate text-sm font-medium', collapsed && 'sm:hidden')}>
              {studentName}
            </span>
          </div>
        )}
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
