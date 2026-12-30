import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { ClassOverview } from '../use-classes'

export function ClassTodoList({ overview }: { overview: ClassOverview }) {
  const items = [
    { count: overview.inactive, label: 'học viên chưa học trong 7 ngày qua', to: '?tab=progress&filter=inactive' },
    { count: overview.overdue, label: 'học viên có bài quá hạn', to: '?tab=progress&filter=overdue' },
    { count: overview.noAccount, label: 'học viên chưa có tài khoản', to: '?tab=students&account=none' },
  ].filter((item) => item.count > 0)

  return (
    <section className="border-border bg-card rounded-xl border-[1.5px] p-4 sm:p-5">
      <h2 className="text-sm font-semibold">Cần xử lý</h2>
      {items.length === 0 ? (
        <p className="text-muted-foreground mt-3 text-sm">Không có việc nào cần xử lý.</p>
      ) : (
        <ul className="divide-border mt-2 divide-y">
          {items.map((item) => (
            <li key={item.to}>
              <Link to={item.to} className="flex items-center justify-between gap-3 py-2.5 text-sm hover:underline">
                <span>
                  <strong className="tabular-nums">{item.count}</strong> {item.label}
                </span>
                <ChevronRight className="text-muted-foreground size-4 shrink-0" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
