/**
 * Danh sách câu bên cạnh trang xem lại: tô màu theo đúng/sai, bấm là nhảy tới câu.
 *
 * ─── VÌ SAO CẦN ─────────────────────────────────────────────────────────────
 *
 * Xem lại 200 câu bằng cách cuộn thì không thấy được bức tranh: sai bao nhiêu, sai chỗ
 * nào, cụm nào sai liền nhau. Một lưới màu trả lời cả ba câu đó trong một cái nhìn, và
 * bấm vào là tới thẳng câu cần xem.
 *
 * ─── MÀU KHÔNG PHẢI TÍN HIỆU DUY NHẤT ──────────────────────────────────────
 *
 * 8% nam giới mù màu đỏ-lục. Nên mỗi ô có `title` + `aria-label` nói rõ bằng chữ, và
 * bảng chú giải bên dưới cũng bằng chữ — cùng nguyên tắc đã dùng ở thẻ câu ("đúng" /
 * "bạn chọn" là nhãn chữ, không chỉ viền màu).
 *
 * Phân loại dùng CHUNG `reviewStatus` với thẻ câu; hai bảng phân loại song song thì
 * lưới sẽ nói khác thẻ, và học sinh không biết tin cái nào.
 */
import { reviewStatus, type ReviewStatus } from '../review-status'
import { cn } from '@/lib/utils'
import type { ReviewQuestion } from '../result-types'

const SQUARE: Record<ReviewStatus, string> = {
  correct: 'bg-emerald-500/15 border-emerald-500/50 text-emerald-800 dark:text-emerald-300',
  wrong: 'bg-destructive/15 border-destructive/50 text-destructive',
  late: 'bg-amber-500/15 border-amber-500/50 text-amber-800 dark:text-amber-300',
  blank: 'bg-muted border-border text-muted-foreground',
}

const LEGEND: { status: ReviewStatus; label: string }[] = [
  { status: 'correct', label: 'Đúng' },
  { status: 'wrong', label: 'Sai' },
  { status: 'late', label: 'Gửi muộn' },
  { status: 'blank', label: 'Bỏ trống' },
]

const STATUS_TEXT: Record<ReviewStatus, string> = {
  correct: 'đúng',
  wrong: 'sai',
  late: 'gửi muộn, không tính',
  blank: 'không trả lời',
}

type Props = {
  questions: ReviewQuestion[]
  /** Part đang hiển thị — để làm nổi phần đang xem. */
  currentPart: number | null
  onJump: (questionNo: number) => void
}

export function ReviewNavigator({ questions, currentPart, onJump }: Props) {
  const parts = [...new Set(questions.map((q) => q.part))].sort((a, b) => a - b)
  const wrongCount = questions.filter((q) => reviewStatus(q) === 'wrong').length

  return (
    <div className="border-border bg-card space-y-3 rounded-xl border p-3">
      <div>
        <p className="text-sm font-semibold">Danh sách câu</p>
        <p className="text-muted-foreground text-xs">
          {wrongCount > 0 ? `${wrongCount} câu sai` : 'Không câu nào sai'} · bấm để tới câu đó
        </p>
      </div>

      {parts.map((part) => (
        <div key={part} className="space-y-1.5">
          <p
            className={cn(
              'text-xs font-medium',
              part === currentPart ? 'text-foreground' : 'text-muted-foreground',
            )}
          >
            Part {part}
          </p>
          <div className="flex flex-wrap gap-1">
            {questions
              .filter((q) => q.part === part)
              .sort((a, b) => a.question_no - b.question_no)
              .map((q) => {
                const status = reviewStatus(q)
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => onJump(q.question_no)}
                    title={`Câu ${q.question_no} — ${STATUS_TEXT[status]}`}
                    aria-label={`Câu ${q.question_no}, ${STATUS_TEXT[status]}`}
                    className={cn(
                      'h-8 w-8 rounded border text-xs font-medium tabular-nums',
                      'hover:ring-ring transition-shadow hover:ring-2',
                      SQUARE[status],
                    )}
                  >
                    {q.question_no}
                  </button>
                )
              })}
          </div>
        </div>
      ))}

      <div className="border-border flex flex-wrap gap-x-3 gap-y-1 border-t pt-2">
        {LEGEND.map(({ status, label }) => (
          <span key={status} className="text-muted-foreground flex items-center gap-1 text-xs">
            <span className={cn('inline-block h-3 w-3 rounded border', SQUARE[status])} />
            {label}
          </span>
        ))}
      </div>
    </div>
  )
}
