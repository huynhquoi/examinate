/**
 * Thẻ các đề mở luyện tập. Phase 04: mở nốt Part 1–4 (Nghe) và Full test.
 *
 * Nút Nghe cho part P chỉ hiện khi P ∈ `exam.parts` VÀ `exam.hasListening` — dùng
 * thẳng cờ server trả, ĐỪNG suy từ việc `audioSegments` rỗng sau khi đã gọi
 * `practice-start` (lúc đó em ấy đã bấm rồi, xem phase-04.md Key Insights).
 *
 * Nút Full test chỉ hiện khi đề có ĐỦ cả Nghe và Đọc — đề Reading-only thì nó sẽ
 * giống hệt "luyện cả ba part Đọc" nhưng gắn nhãn sai, nên không hiện.
 */
import { LISTENING_PARTS, READING_PARTS } from '@/lib/toeic-constants'
import { cn } from '@/lib/utils'
import type { PracticeExamCard, PracticeHub } from '../practice-types'

const LISTENING = new Set<number>(LISTENING_PARTS)
const READING = new Set<number>(READING_PARTS)

function PartButton({
  label,
  enabled,
  onClick,
}: {
  label: string
  enabled: boolean
  onClick?: () => void
}) {
  return (
    <button
      type="button"
      disabled={!enabled}
      onClick={onClick}
      className={cn(
        'rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors',
        enabled
          ? 'border-primary text-primary hover:bg-primary/10'
          : 'border-border text-muted-foreground cursor-not-allowed opacity-60',
      )}
    >
      {label}
    </button>
  )
}

function ExamCard({
  exam,
  onPracticePart,
  onPracticeFullTest,
}: {
  exam: PracticeExamCard
  onPracticePart: (part: number) => void
  onPracticeFullTest: () => void
}) {
  const readingParts = exam.parts.filter((p) => READING.has(p))
  // Nghe chỉ hiện khi part có trong đề VÀ server xác nhận đề có audio (`hasListening`).
  const listeningParts = exam.hasListening ? exam.parts.filter((p) => LISTENING.has(p)) : []
  const showFullTest = exam.hasListening && readingParts.length > 0

  return (
    <div className="border-border bg-card space-y-3 rounded-xl border p-4">
      <div>
        <h3 className="text-sm font-semibold">{exam.title}</h3>
        <p className="text-muted-foreground text-xs">Đã luyện {exam.practiceCount} lượt</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {listeningParts.map((part) => (
          <PartButton
            key={part}
            label={`Part ${part}`}
            enabled
            onClick={() => onPracticePart(part)}
          />
        ))}
        {readingParts.map((part) => (
          <PartButton
            key={part}
            label={`Part ${part}`}
            enabled
            onClick={() => onPracticePart(part)}
          />
        ))}
        {showFullTest && (
          <PartButton label="Full test" enabled onClick={onPracticeFullTest} />
        )}
      </div>
    </div>
  )
}

type Props = {
  hub: PracticeHub
  onPracticePart: (examId: string, part: number) => void
  onPracticeFullTest: (examId: string) => void
}

export function PracticeHubView({ hub, onPracticePart, onPracticeFullTest }: Props) {
  return (
    <div className="space-y-3">
      <p className="text-muted-foreground text-sm">
        Xin chào, <strong className="text-foreground">{hub.studentName}</strong>. Chọn đề để
        luyện tập.
      </p>

      {hub.exams.length === 0 && (
        <p className="border-border bg-card text-muted-foreground rounded-xl border p-4 text-center text-sm">
          Chưa có đề nào mở luyện tập. Hỏi giáo viên nếu bạn nghĩ đây là nhầm lẫn.
        </p>
      )}

      {hub.exams.map((exam) => (
        <ExamCard
          key={exam.id}
          exam={exam}
          onPracticePart={(part) => onPracticePart(exam.id, part)}
          onPracticeFullTest={() => onPracticeFullTest(exam.id)}
        />
      ))}
    </div>
  )
}
