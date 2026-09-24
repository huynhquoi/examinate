/**
 * Ba thẻ Đúng · Sai · Bỏ qua (số câu) — phase 03, Requirements. Bỏ qua tách riêng
 * khỏi Sai (xem `summarize-practice-result.ts`): một câu chưa trả lời không nên
 * trông giống một câu trả lời sai.
 */
import { cn } from '@/lib/utils'
import type { PracticeResultSummary } from './summarize-practice-result'

const ITEMS: { key: keyof Pick<PracticeResultSummary, 'correct' | 'wrong' | 'skipped'>; label: string; className: string }[] = [
  {
    key: 'correct',
    label: 'Đúng',
    className: 'border-emerald-500/40 bg-emerald-500/5 text-emerald-700 dark:text-emerald-400',
  },
  { key: 'wrong', label: 'Sai', className: 'border-destructive/40 bg-destructive/5 text-destructive' },
  { key: 'skipped', label: 'Bỏ qua', className: 'border-border bg-muted text-muted-foreground' },
]

export function ResultOutcomeCards({ summary }: { summary: PracticeResultSummary }) {
  return (
    <div className="grid grid-cols-3 gap-3">
      {ITEMS.map(({ key, label, className }) => (
        <div key={key} className={cn('rounded-xl border p-4 text-center', className)}>
          <p className="text-2xl font-bold tabular-nums">{summary[key]}</p>
          <p className="text-sm font-medium">{label}</p>
        </div>
      ))}
    </div>
  )
}
