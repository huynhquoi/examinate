import { ChevronRight, FileWarning, KeyRound, School, UserX, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'
import type { AdminOverview } from './use-admin-overview'

type Item = { to: string; icon: LucideIcon; label: string; note: string; count: number; warn?: boolean }

export function OverviewTodo({ todo }: { todo: AdminOverview['todo'] }) {
  const all: Item[] = [
    {
      to: '/admin/users?class=none',
      icon: School,
      label: 'Học viên chưa xếp lớp',
      note: 'Chưa giáo viên nào theo dõi được',
      count: todo.studentsNoClass,
    },
    {
      to: '/admin/users?status=no-account',
      icon: KeyRound,
      label: 'Học viên chưa có tài khoản',
      note: 'Chưa đăng nhập được',
      count: todo.studentsNoAccount,
    },
    {
      to: '/admin/users?status=orphan',
      icon: UserX,
      label: 'Tài khoản thiếu hồ sơ',
      note: 'Có tài khoản nhưng không có quyền gì',
      count: todo.orphanAccounts,
      warn: true,
    },
    {
      to: '/admin/exams?review=1',
      icon: FileWarning,
      label: 'Đề cần kiểm tra',
      note: 'Thiếu giải thích hoặc transcript',
      count: todo.examsToReview ?? 0,
      warn: true,
    },
  ]
  const items = all.filter((item) => item.count > 0)
  if (items.length === 0) return <p className="text-muted-foreground text-sm">Không còn việc nào cần xử lý.</p>

  return (
    <ul className="divide-border -mx-2 divide-y-[1.5px]">
      {items.map(({ to, icon: Icon, label, note, count, warn }) => (
        <li key={to}>
          <Link
            to={to}
            className="hover:bg-accent focus-visible:ring-ring/50 flex items-center gap-3 rounded-lg px-2 py-3 outline-none focus-visible:ring-2"
          >
            <span
              className={cn(
                'flex size-9 shrink-0 items-center justify-center rounded-lg',
                warn ? 'bg-accent-pink-soft text-accent-pink-soft-foreground' : 'bg-muted text-muted-foreground',
              )}
            >
              <Icon aria-hidden className="size-5" />
            </span>
            <span className="min-w-0 grow">
              <span className="block text-sm font-medium">{label}</span>
              <span className="text-muted-foreground block text-xs">{note}</span>
            </span>
            <span className="text-lg font-bold tabular-nums">{count.toLocaleString('vi-VN')}</span>
            <ChevronRight aria-hidden className="text-muted-foreground size-4 shrink-0" />
          </Link>
        </li>
      ))}
    </ul>
  )
}
