import { BarChart3, ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'
import type { ExamOverview } from '../exam-card-progress'

const CARD = 'border-border bg-card rounded-2xl border-[1.5px] p-4 shadow-sm'

function Cell({ value, label, className }: { value: number; label: string; className: string }) {
  return (
    <div className={cn('rounded-xl px-0.5 py-2.5 text-center', className)}>
      <p className="text-xl leading-none font-bold tabular-nums">{value}</p>
      <p className="mt-1 text-xs leading-tight whitespace-nowrap">{label}</p>
    </div>
  )
}

export function HubOverviewCard({ overview }: { overview: ExamOverview | null }) {
  return (
    <section aria-labelledby="hub-overview" className={cn(CARD, 'space-y-3')}>
      <Link to="/history" className="flex items-center justify-between gap-2">
        <h2 id="hub-overview" className="flex items-center gap-2 text-base font-bold">
          <BarChart3 aria-hidden className="text-primary size-5" />
          Tổng quan luyện đề
        </h2>
        <ChevronRight aria-hidden className="text-muted-foreground size-5" />
      </Link>
      <div className="grid grid-cols-3 gap-2">
        <Cell value={overview?.doing ?? 0} label="Đang làm" className="bg-primary-soft text-primary-soft-foreground" />
        <Cell value={overview?.done ?? 0} label="Đã hoàn thành" className="bg-success-soft text-success-soft-foreground" />
        <Cell value={overview?.none ?? 0} label="Chưa làm" className="bg-muted text-muted-foreground" />
      </div>
      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between text-sm">
          <span className="text-muted-foreground">Tiến độ chung</span>
          <span className="font-bold tabular-nums">{overview?.percent ?? 0}%</span>
        </div>
        <div aria-hidden className="bg-muted h-2 overflow-hidden rounded-full">
          <div className="bg-primary-ink h-full rounded-full" style={{ width: `${overview?.percent ?? 0}%` }} />
        </div>
      </div>
    </section>
  )
}
