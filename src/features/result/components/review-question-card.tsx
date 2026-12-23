import { vocabBlockProps, vocabQuestionProps } from '@/features/vocab/capture/vocab-zone'
import { cn } from '@/lib/utils'
import type { ReviewQuestion } from '../result-types'
import { reviewStatus, type ReviewStatus } from '../review-status'

const OPTIONS = [
  { key: 'A', field: 'option_a' },
  { key: 'B', field: 'option_b' },
  { key: 'C', field: 'option_c' },
  { key: 'D', field: 'option_d' },
] as const

const VERDICT: Record<ReviewStatus, { label: string; className: string }> = {
  correct: { label: 'Đúng', className: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' },
  blank: { label: 'Không trả lời', className: 'bg-muted text-muted-foreground' },
  late: {
    label: 'Gửi muộn — không tính',
    className: 'bg-amber-500/10 text-amber-700 dark:text-amber-400',
  },
  wrong: { label: 'Sai', className: 'bg-destructive/10 text-destructive' },
}

type Mode = 'review' | 'answer-key'

export function QuestionCard({ q, mode = 'review' }: { q: ReviewQuestion; mode?: Mode }) {
  const v = VERDICT[reviewStatus(q)]
  const available = OPTIONS.filter(({ key, field }) => q[field] !== null || key !== 'D' || q.part === 1)

  return (
    <div {...vocabQuestionProps(q.id)} className="border-border space-y-2 border-t p-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-semibold">Câu {q.question_no}</span>
        {mode === 'review' && (
          <span className={cn('rounded px-2 py-0.5 text-sm font-medium', v.className)}>{v.label}</span>
        )}
      </div>

      {q.question_text && <p className="text-sm leading-relaxed">{q.question_text}</p>}

      <div className="space-y-1">
        {available.map(({ key, field }) => {
          const isRight = q.correct_answer === key
          const isMine = mode === 'review' && q.selected === key
          return (
            <div
              key={key}
              className={cn(
                'flex items-start gap-2 rounded-lg border p-2 text-sm',
                isRight
                  ? 'border-emerald-500/40 bg-emerald-500/5'
                  : isMine
                    ? 'border-destructive/40 bg-destructive/5'
                    : 'border-border',
              )}
            >
              <span className="w-5 shrink-0 font-semibold">{key}</span>
              <span {...vocabBlockProps} className="flex-1">
                {q[field]}
              </span>
              {isRight && <span className="shrink-0 text-sm font-medium text-emerald-700 dark:text-emerald-400">đúng</span>}
              {isMine && !isRight && (
                <span className="text-destructive shrink-0 text-sm font-medium">bạn chọn</span>
              )}
            </div>
          )
        })}
      </div>

      {q.explanation && (
        <p className="bg-muted/50 rounded-lg p-2.5 text-sm leading-relaxed whitespace-pre-line">
          <strong className="mr-1">Giải thích:</strong>
          <span {...vocabBlockProps}>{q.explanation}</span>
        </p>
      )}
    </div>
  )
}

