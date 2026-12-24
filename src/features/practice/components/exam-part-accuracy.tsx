import { Card, CardContent } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { buildPartAccuracy, type PartAccuracyRow } from '../part-accuracy'
import type { ExamPartStatsState } from '../use-exam-part-stats'

const BAR_TONE = { listening: 'bg-primary-ink', reading: 'bg-accent-pink' } as const

function PartRow({ row }: { row: PartAccuracyRow }) {
  return (
    <li className="grid grid-cols-[4.5rem_1fr] items-center gap-x-3 gap-y-1 sm:grid-cols-[4.5rem_1fr_11rem]">
      <span className="text-sm font-medium">Part {row.part}</span>
      <div
        role="progressbar"
        aria-label={`Độ chính xác Part ${row.part}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={row.percent ?? undefined}
        className="bg-muted h-2 overflow-hidden rounded-full"
      >
        <div className={cn('h-full rounded-full', BAR_TONE[row.tone])} style={{ width: `${row.percent ?? 0}%` }} />
      </div>
      <span className="text-muted-foreground col-span-2 text-xs tabular-nums sm:col-span-1 sm:text-right">
        {row.percent === null ? 'Chưa luyện' : `${row.correct}/${row.total} câu · ${row.percent}%`}
      </span>
    </li>
  )
}

export function ExamPartAccuracy({ parts, state }: { parts: number[]; state: ExamPartStatsState }) {
  let body
  if (state.status === 'loading') {
    body = <p className="text-muted-foreground text-sm">Đang tải…</p>
  } else if (state.status === 'error') {
    body = <p className="text-muted-foreground text-sm">Chưa tải được độ chính xác theo Part.</p>
  } else if (state.stats.submittedAttempts === 0) {
    body = (
      <p className="text-muted-foreground text-sm">
        Bạn chưa nộp lượt nào cho đề này — làm full test hoặc luyện Part để xem độ chính xác theo Part.
      </p>
    )
  } else {
    const { rows, weakest } = buildPartAccuracy(parts, state.stats)
    body = (
      <>
        {weakest && weakest.percent !== null && (
          <p className="text-sm">
            Part yếu nhất của bạn: <span className="font-semibold">Part {weakest.part}</span> ({weakest.percent}%)
          </p>
        )}
        <ul className="space-y-3">
          {rows.map((row) => (
            <PartRow key={row.part} row={row} />
          ))}
        </ul>
      </>
    )
  }

  return (
    <Card>
      <CardContent className="space-y-3">
        <h2 className="text-base font-semibold">Độ chính xác theo Part</h2>
        {body}
      </CardContent>
    </Card>
  )
}
