/**
 * "Đáp án": lưới theo part, mỗi ô số câu · bạn chọn → đáp án + [Chi tiết] (phase
 * 03, Requirements). [Chi tiết] KHÔNG tự mở Sheet ở đây — chỉ báo `onOpenDetail`
 * lên `practice-result-view.tsx`, nơi giữ MỘT Sheet dùng chung cho mọi ô (mở N
 * Sheet, một cho mỗi câu, là lãng phí không cần thiết).
 */
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { ReviewQuestion } from '../result-types'
import { classifyPracticeQuestion } from './summarize-practice-result'

const CELL_CLASS = {
  correct: 'border-emerald-500/40 bg-emerald-500/5',
  wrong: 'border-destructive/40 bg-destructive/5',
  skipped: 'border-border bg-muted/40',
} as const

type Props = {
  questions: ReviewQuestion[]
  onOpenDetail: (questionId: string) => void
}

export function AnswerGrid({ questions, onOpenDetail }: Props) {
  const parts = [...new Set(questions.map((q) => q.part))].sort((a, b) => a - b)

  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold">Đáp án</h2>

      {parts.map((part) => {
        const rows = questions
          .filter((q) => q.part === part)
          .sort((a, b) => a.question_no - b.question_no)

        return (
          <div key={part} className="space-y-1.5">
            <p className="text-muted-foreground text-sm font-medium">Part {part}</p>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
              {rows.map((q) => {
                const status = classifyPracticeQuestion(q)
                return (
                  <div
                    key={q.id}
                    className={cn(
                      'flex items-center justify-between gap-2 rounded-lg border p-2 text-sm',
                      CELL_CLASS[status],
                    )}
                  >
                    <span>
                      <strong className="tabular-nums">Câu {q.question_no}</strong>
                      <span className="text-muted-foreground mx-1">·</span>
                      {q.selected ?? '—'} → {q.correct_answer}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => onOpenDetail(q.id)}
                    >
                      Chi tiết
                    </Button>
                  </div>
                )
              })}
            </div>
          </div>
        )
      })}
    </section>
  )
}
