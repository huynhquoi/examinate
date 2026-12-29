import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { AdminOverview } from './use-admin-overview'

export function OverviewTodo({ todo }: { todo: AdminOverview['todo'] }) {
  const items = [
    { to: '/admin/users?class=none', label: 'học viên chưa xếp lớp', count: todo.studentsNoClass },
    { to: '/admin/users?role=no-account', label: 'học viên chưa có tài khoản', count: todo.studentsNoAccount },
    { to: '/admin/users?role=orphan', label: 'tài khoản thiếu hồ sơ', count: todo.orphanAccounts },
    { to: '/admin/exams?review=1', label: 'đề cần kiểm tra', count: todo.examsToReview ?? 0 },
  ].filter((item) => item.count > 0)

  return (
    <section aria-labelledby="overview-todo" className="space-y-2">
      <h2 id="overview-todo" className="text-lg font-bold">
        Cần xử lý
      </h2>
      {items.length === 0 ? (
        <p className="text-muted-foreground text-sm">Không còn việc nào cần xử lý.</p>
      ) : (
        <ul className="border-border divide-border divide-y-[1.5px] overflow-hidden rounded-xl border-[1.5px]">
          {items.map((item) => (
            <li key={item.to}>
              <Link to={item.to} className="hover:bg-accent flex items-center gap-2 px-4 py-3 text-sm">
                <span className="grow">
                  <strong className="tabular-nums">{item.count}</strong> {item.label}
                </span>
                <ChevronRight aria-hidden className="text-muted-foreground size-4" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
