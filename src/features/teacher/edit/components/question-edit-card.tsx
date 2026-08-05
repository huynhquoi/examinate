/**
 * Sửa MỘT câu: đề bài, bốn lựa chọn, đáp án đúng, giải thích.
 *
 * ─── PART 2 CHỈ CÓ BA LỰA CHỌN ─────────────────────────────────────────────
 *
 * `option_d` phải NULL và đáp án ∈ A/B/C (§3, CHECK `part2_has_three_options`). Ô D
 * KHÔNG render ở Part 2 — hiện nó rồi khoá lại là mời người ta thử, còn không hiện
 * thì luật tự hiển nhiên.
 *
 * ─── PART 1 VÀ 2 KHÔNG BẮT BUỘC TEXT ───────────────────────────────────────
 *
 * Nội dung nằm trong audio (§3). Ô vẫn cho nhập — GV muốn ghi chú thì cứ ghi — nhưng
 * không có gì đòi phải điền, đúng như importer.
 */
import { PART_SPEC, isPartNumber } from '@/lib/toeic-constants'
import { cn } from '@/lib/utils'
import type { EditableQuestion } from '../edit-types'

const FIELD =
  'border-border bg-background w-full rounded-lg border px-2.5 py-1.5 text-sm ' +
  'disabled:bg-muted disabled:text-muted-foreground'

type Props = {
  question: EditableQuestion
  disabled: boolean
  onChange: (next: EditableQuestion) => void
  registerRef: (questionNo: number, el: HTMLElement | null) => void
}

export function QuestionEditCard({ question: q, disabled, onChange, registerRef }: Props) {
  const optionCount = isPartNumber(q.part) ? PART_SPEC[q.part].options : 4
  const letters = optionCount === 3 ? (['A', 'B', 'C'] as const) : (['A', 'B', 'C', 'D'] as const)

  const set = <K extends keyof EditableQuestion>(key: K, value: EditableQuestion[K]) =>
    onChange({ ...q, [key]: value })

  return (
    <div
      ref={(el) => registerRef(q.question_no, el)}
      className="border-border space-y-2 rounded-lg border p-3"
    >
      <p className="text-xs font-semibold tabular-nums">Câu {q.question_no}</p>

      <textarea
        value={q.question_text ?? ''}
        onChange={(e) => set('question_text', e.target.value)}
        disabled={disabled}
        rows={2}
        placeholder={q.part <= 2 ? 'Part 1/2 thường không có đề bài trên giấy' : 'Đề bài'}
        className={FIELD}
        aria-label={`Đề bài câu ${q.question_no}`}
      />

      <div className="space-y-1.5">
        {letters.map((letter) => {
          const field = `option_${letter.toLowerCase()}` as keyof EditableQuestion
          const isAnswer = q.correct_answer === letter
          return (
            <div key={letter} className="flex items-center gap-2">
              <label
                className={cn(
                  'flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs font-semibold',
                  isAnswer
                    ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                    : 'border-border hover:bg-accent',
                  disabled && 'cursor-not-allowed opacity-60',
                )}
              >
                <input
                  type="radio"
                  name={`answer-${q.id}`}
                  checked={isAnswer}
                  onChange={() => set('correct_answer', letter)}
                  disabled={disabled}
                  className="sr-only"
                  aria-label={`Đặt ${letter} là đáp án đúng của câu ${q.question_no}`}
                />
                {letter}
                {/* Nhãn chữ, không chỉ màu — cùng nguyên tắc a11y với lưới câu. */}
                {isAnswer && <span className="font-normal">đáp án</span>}
              </label>
              <input
                type="text"
                value={(q[field] as string | null) ?? ''}
                onChange={(e) => set(field, e.target.value as EditableQuestion[typeof field])}
                disabled={disabled}
                className={FIELD}
                aria-label={`Lựa chọn ${letter} của câu ${q.question_no}`}
              />
            </div>
          )
        })}
      </div>

      <textarea
        value={q.explanation ?? ''}
        onChange={(e) => set('explanation', e.target.value)}
        disabled={disabled}
        rows={2}
        placeholder="Giải thích (chỉ lộ khi giáo viên mở phần xem lại)"
        className={FIELD}
        aria-label={`Giải thích câu ${q.question_no}`}
      />
    </div>
  )
}
