import { BarChart3, Headphones, History, Target } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

type Props = { total: number | null; exams: number | null; dictation: number | null }

const TILE = 'border-border bg-card flex min-w-0 items-center gap-2 rounded-2xl border-[1.5px] p-2.5 shadow-sm sm:gap-3 sm:p-3'

function Tile({ icon, label, value }: { icon: ReactNode; label: string; value: number | null }) {
  return (
    <>
      <span aria-hidden className="bg-primary-soft text-primary-soft-foreground hidden size-10 shrink-0 place-items-center rounded-xl sm:grid">
        {icon}
      </span>
      <span className="min-w-0">
        <span className="text-muted-foreground block text-xs leading-tight">{label}</span>
        <span className="block text-xl leading-tight font-extrabold tabular-nums sm:text-2xl">{value ?? '—'}</span>
      </span>
    </>
  )
}

export function HistoryPageHeader({ total, exams, dictation }: Props) {
  return (
    <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
      <div className="flex items-center gap-3 sm:gap-4">
        <span aria-hidden className="bg-primary-soft text-primary-soft-foreground grid size-11 shrink-0 place-items-center rounded-xl sm:size-14">
          <History className="size-6 sm:size-7" />
        </span>
        <div className="min-w-0">
          <h1 className="text-xl leading-tight font-extrabold sm:text-2xl">Lịch sử luyện tập</h1>
          <p className="text-muted-foreground text-sm">
            Xem lại toàn bộ quá trình luyện thi, luyện tập và luyện nghe điền từ.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 sm:gap-3 xl:w-[38rem] xl:shrink-0">
        <div className={TILE}>
          <Tile icon={<Target className="size-5" />} label="Tổng lượt luyện" value={total} />
        </div>
        <div className={TILE}>
          <Tile icon={<BarChart3 className="size-5" />} label="Đề thi đã làm" value={exams} />
        </div>
        <Link to="/dictation/history" className={`${TILE} hover:bg-accent transition-colors`}>
          <Tile icon={<Headphones className="size-5" />} label="Buổi nghe điền từ" value={dictation} />
        </Link>
      </div>
    </div>
  )
}
