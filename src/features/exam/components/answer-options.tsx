/**
 * Bốn (hoặc ba) lựa chọn của một câu.
 *
 * Part 2 chỉ có A/B/C — `option_d === null` (§3). Không hardcode 4 nút rồi ẩn cái
 * thứ tư: dựng danh sách từ dữ liệu thật thì Part 2 đúng tự nhiên, và một câu
 * thiếu option do lỗi nhập đề sẽ lộ ra ngay chứ không im lặng render nút rỗng.
 */
import { useRef } from 'react'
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

  /**
   * Điều hướng bằng phím mũi tên trong nhóm radio.
   *
   * `role="radiogroup"` là một lời hứa với người dùng bàn phím: mũi tên di chuyển
   * TRONG nhóm, Tab nhảy sang nhóm kế. Không có handler này thì Tab phải bấm qua
   * từng lựa chọn — 100 câu × 4 nút = 400 lần Tab để tới cuối bài.
   *
   * Không làm roving tabindex: giữ cả bốn nút focus được bằng Tab là hành vi hiện
   * tại và nó KHÔNG hỏng, chỉ chậm. Mũi tên là đường nhanh thêm vào, không phải
   * thay thế — sửa ít nhất ở chỗ cần sửa.
   */
  const groupRef = useRef<HTMLDivElement>(null)

  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1
      : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1
      : 0
    if (step === 0) return

    const radios = groupRef.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]')
    if (!radios || radios.length === 0) return

    const list = [...radios]
    const from = list.indexOf(document.activeElement as HTMLButtonElement)
    // Chưa focus vào nút nào (mũi tên bấm khi focus ở chính group) → vào nút đầu.
    const next = from === -1 ? 0 : (from + step + list.length) % list.length

    e.preventDefault() // không để trang cuộn theo
    list[next].focus()
    // CỐ Ý không tự chọn khi di chuyển: mũi tên để XEM, Space/Enter để CHỌN. Tự
    // chọn theo focus là cách làm học sinh đổi đáp án mà không biết.
  }

  return (
    <div
      ref={groupRef}
      role="radiogroup"
      aria-label={`Đáp án câu ${question.question_no}`}
      onKeyDown={onKeyDown}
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
