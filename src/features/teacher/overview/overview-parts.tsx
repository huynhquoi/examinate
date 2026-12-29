import { cn } from '@/lib/utils'
import { toPercent } from '../stats/stats-schema'
import type { StatsPart } from '../stats/use-practice-stats-filtered'

const PARTS = [1, 2, 3, 4, 5, 6, 7]
// Fewer answers than this say more about luck than about the class.
const MIN_ANSWERED = 20

const barColor = (percent: number) =>
  percent >= 75 ? 'bg-success-soft-foreground' : percent >= 50 ? 'bg-accent-pink' : 'bg-destructive'

export function OverviewParts({ parts }: { parts: StatsPart[] }) {
  return (
    <>
      <ul className="space-y-4">
        {PARTS.map((part) => {
          const { answered, correct } = parts.find((p) => p.part === part) ?? { answered: 0, correct: 0 }
          const percent = toPercent(correct, answered)
          const enough = answered >= MIN_ANSWERED
          return (
            <li key={part} className="flex items-center gap-3 text-sm">
              <span className="w-12 shrink-0 font-medium">Part {part}</span>
              {enough ? (
                <>
                  <span aria-hidden className="bg-muted h-2 min-w-0 grow overflow-hidden rounded-full">
                    <span className={cn('block h-full rounded-full', barColor(percent))} style={{ width: `${percent}%` }} />
                  </span>
                  <span className="w-11 shrink-0 text-right font-semibold tabular-nums">{percent}%</span>
                </>
              ) : (
                <span className="text-muted-foreground grow text-right text-xs">Chưa đủ dữ liệu</span>
              )}
            </li>
          )
        })}
      </ul>
      <p className="text-muted-foreground mt-4 text-xs">
        Chỉ tính bài Thi thử đã nộp. Part có dưới {MIN_ANSWERED} câu trả lời thì chưa hiện tỷ lệ.
      </p>
    </>
  )
}
