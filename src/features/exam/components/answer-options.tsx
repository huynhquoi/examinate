/**
 * Bốn (hoặc ba) lựa chọn của một câu.
 *
 * Part 2 chỉ có A/B/C — `option_d === null` (§3). Không hardcode 4 nút rồi ẩn cái
 * thứ tư: dựng danh sách từ dữ liệu thật thì Part 2 đúng tự nhiên, và một câu
 * thiếu option do lỗi nhập đề sẽ lộ ra ngay chứ không im lặng render nút rỗng.
 */
import { cn } from '@/lib/utils'
import type { AnswerOption } from '../answer-storage'
import type { ClientQuestion } from '../exam-types'

const LABELS: { key: AnswerOption; field: keyof ClientQuestion }[] = [
  { key: 'A', field: 'option_a' },
  { key: 'B', field: 'option_b' },
  { key: 'C', field: 'option_c' },
  { key: 'D', field: 'option_d' },
]

type Props = {
  question: ClientQuestion
  selected: AnswerOption | undefined
  onSelect: (option: AnswerOption) => void
}

export function AnswerOptions({ question, selected, onSelect }: Props) {
  /**
   * Chỉ giữ option có dữ liệu — TRỪ Part 1 và Part 2.
   *
   * Part 1 và Part 2 hầu như không có text trên giấy: nội dung nằm trong audio
   * (§3), và importer CỐ Ý không bắt buộc `opt_a..opt_d` cho part < 3
   * (`validate-question-rows.ts` → `checkOptions`). Với hai part đó nút chỉ hiện
   * chữ cái — đúng, giống phiếu trả lời thật.
   *
   * `part === 1` ở nhánh D KHÔNG phải phòng thủ thừa: Part 1 có **4** đáp án
   * (`PART_SPEC[1].options === 4`) nhưng cả bốn đều null trên đề thật, nên nếu chỉ
   * xét `option_d !== null` thì Part 1 render **3** nút cho một câu 4 đáp án — học
   * sinh không chọn được D. Hiện chưa lộ vì Reading chỉ có part 5–7 (validator bảo
   * đảm cả 4 option non-null ở đó); nó sẽ lộ khi phase 07 dùng lại component này.
   *
   * Part 2 thì `option_d` PHẢI null và không được render (§3) — validator cưỡng chế.
   */
  const available = LABELS.filter(({ key, field }) => {
    if (key === 'D') return question.option_d !== null || question.part === 1
    return question[field] !== null || question.part <= 2
  })

  return (
    <div
      role="radiogroup"
      aria-label={`Đáp án câu ${question.question_no}`}
      className="space-y-2"
    >
      {available.map(({ key, field }) => {
        const text = question[field] as string | null
        const isSelected = selected === key

        return (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={isSelected}
            onClick={() => onSelect(key)}
            className={cn(
              'flex w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors',
              'hover:bg-accent focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none',
              isSelected
                ? 'border-primary bg-primary/5 ring-primary/30 ring-1'
                : 'border-border',
            )}
          >
            <span
              className={cn(
                'flex size-7 shrink-0 items-center justify-center rounded-full border text-sm font-semibold',
                isSelected
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-muted-foreground/40 text-muted-foreground',
              )}
            >
              {key}
            </span>
            {/* Part 1/2 không có text — chỉ chữ cái là đủ, không render span rỗng. */}
            {text ? <span className="pt-0.5 text-sm leading-relaxed">{text}</span> : null}
          </button>
        )
      })}
    </div>
  )
}
