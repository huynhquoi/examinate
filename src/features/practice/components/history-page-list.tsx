import { CalendarDays } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import type { DayGroup } from '../history-page-logic'
import { HistoryPageRow } from './history-page-row'

type Props = { groups: DayGroup[]; hasAnyItems: boolean; onResetFilters: () => void }

export function HistoryPageList({ groups, hasAnyItems, onResetFilters }: Props) {
  if (groups.length === 0) {
    return (
      <div className="border-border bg-card space-y-3 rounded-2xl border-[1.5px] p-6 text-center shadow-sm">
        {hasAnyItems ? (
          <>
            <p className="text-muted-foreground text-sm">Không có lượt nào khớp bộ lọc.</p>
            <Button type="button" variant="outline" onClick={onResetFilters} className="pointer-coarse:h-11">
              Xóa bộ lọc
            </Button>
          </>
        ) : (
          <>
            <p className="text-muted-foreground text-sm">Bạn chưa có lượt luyện tập nào. Chọn một đề để bắt đầu nhé.</p>
            <Button asChild className="pointer-coarse:h-11">
              <Link to="/practice">Đi tới luyện tập thi</Link>
            </Button>
          </>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {groups.map((group) => (
        <section key={group.key} className="border-border bg-card overflow-hidden rounded-2xl border-[1.5px] shadow-sm">
          <h2 className="bg-primary-soft text-primary-soft-foreground flex items-center justify-between gap-3 px-3 py-2.5 text-sm font-bold sm:px-4">
            <span className="inline-flex min-w-0 items-center gap-2">
              <CalendarDays aria-hidden className="size-4 shrink-0" />
              {group.label}
            </span>
            <span className="shrink-0 text-xs font-semibold sm:text-sm">{group.items.length} lượt<span className="hidden sm:inline"> luyện tập</span>
            </span>
          </h2>
          <ul className="divide-border divide-y">
            {group.items.map((item) => (
              <HistoryPageRow key={item.key} item={item} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
