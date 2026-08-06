/**
 * Màn chọn part/full test của MỘT đề — vào bằng cách bấm thẻ ở hub.
 *
 * CHỌN NHIỀU part cùng lúc, trộn Nghe+Đọc tự do (feedback: "cho trộn được luôn") —
 * không còn bấm-một-part-là-vào-ngay như bản đầu. Part là Ô CHỌN (toggle, không
 * điều hướng ngay); "Luyện các part đã chọn" mới thực sự sang màn `picking`.
 * "Full test" giữ nguyên là một nút bấm-là-đi-ngay riêng, không liên quan tới các ô
 * đã chọn — full test luôn nghĩa là CẢ đề, không phải "chọn hết mọi part tay".
 */
import { useState } from 'react'
import { LISTENING_PARTS, READING_PARTS } from '@/lib/toeic-constants'
import { cn } from '@/lib/utils'
import type { PracticeExamCard } from '../practice-types'

const LISTENING = new Set<number>(LISTENING_PARTS)
const READING = new Set<number>(READING_PARTS)

function PartToggle({
  part,
  selected,
  onToggle,
}: {
  part: number
  selected: boolean
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={selected}
      onClick={onToggle}
      className={cn(
        'rounded-lg border px-4 py-2 text-sm font-medium transition-colors',
        selected
          ? 'bg-primary text-primary-foreground border-primary'
          : 'border-primary text-primary hover:bg-primary/10',
      )}
    >
      Part {part}
    </button>
  )
}

type Props = {
  exam: PracticeExamCard
  /** 1 hoặc nhiều part, trộn Nghe+Đọc tự do — đã sắp tăng, bỏ trùng (là `Set` nên tự bỏ trùng). */
  onPracticeParts: (parts: number[]) => void
  onPracticeFullTest: () => void
  onBack: () => void
}

export function PracticeExamDetail({ exam, onPracticeParts, onPracticeFullTest, onBack }: Props) {
  const [selected, setSelected] = useState<Set<number>>(new Set())

  const readingParts = exam.parts.filter((p) => READING.has(p))
  // Nghe chỉ hiện khi part có trong đề VÀ server xác nhận đề có audio (`hasListening`).
  const listeningParts = exam.hasListening ? exam.parts.filter((p) => LISTENING.has(p)) : []
  const showFullTest = exam.hasListening && readingParts.length > 0

  const toggle = (part: number) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(part)) next.delete(part)
      else next.add(part)
      return next
    })

  return (
    <div className="mx-auto max-w-md space-y-5 p-4 sm:p-6">
      <button type="button" onClick={onBack} className="text-muted-foreground text-sm hover:underline">
        ← Danh sách đề
      </button>

      <div>
        <h1 className="text-lg font-semibold">{exam.title}</h1>
        <p className="text-muted-foreground text-xs">Đã luyện {exam.practiceCount} lượt</p>
      </div>

      <div className="space-y-4">
        {listeningParts.length > 0 && (
          <div>
            <p className="mb-2 text-sm font-medium">Nghe</p>
            <div className="flex flex-wrap gap-2">
              {listeningParts.map((part) => (
                <PartToggle key={part} part={part} selected={selected.has(part)} onToggle={() => toggle(part)} />
              ))}
            </div>
          </div>
        )}

        {readingParts.length > 0 && (
          <div>
            <p className="mb-2 text-sm font-medium">Đọc</p>
            <div className="flex flex-wrap gap-2">
              {readingParts.map((part) => (
                <PartToggle key={part} part={part} selected={selected.has(part)} onToggle={() => toggle(part)} />
              ))}
            </div>
          </div>
        )}

        <button
          type="button"
          disabled={selected.size === 0}
          onClick={() => onPracticeParts([...selected].sort((a, b) => a - b))}
          className="bg-primary text-primary-foreground w-full rounded-lg px-4 py-2.5 text-sm font-semibold disabled:opacity-50"
        >
          {selected.size === 0 ? 'Chọn ít nhất một part' : `Luyện ${selected.size} part đã chọn`}
        </button>

        {showFullTest && (
          <div>
            <p className="mb-2 text-sm font-medium">Cả đề</p>
            <button
              type="button"
              onClick={onPracticeFullTest}
              className="border-primary text-primary hover:bg-primary/10 rounded-lg border px-4 py-2 text-sm font-medium transition-colors"
            >
              Full test
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
