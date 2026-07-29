/**
 * Bảng điều hướng — 100 ô số, đánh dấu câu đã trả lời.
 *
 * Reading cho tự do di chuyển giữa Part 5–7, không khoá thứ tự. Với 100 câu thì
 * "còn câu nào chưa làm" là câu hỏi học sinh cần trả lời trong một cái nhìn, không
 * phải bằng cách cuộn hết trang.
 *
 * CỐ Ý không hiện đáp án đã chọn (chỉ hiện đã/chưa): ô nhỏ 32px không đọc được
 * chữ, và mục đích ở đây là tìm câu bỏ sót.
 */
import { cn } from '@/lib/utils'
import type { AnswerMap } from '../answer-storage'
import type { ClientQuestion } from '../exam-types'

type Props = {
  questions: ClientQuestion[]
  answers: AnswerMap
  onJump: (questionNo: number) => void
}

export function QuestionNavigator({ questions, answers, onJump }: Props) {
  const answeredCount = questions.filter((q) => answers[q.id] !== undefined).length

  // Nhóm theo part để học sinh định vị được "đang ở Part 6" mà không phải nhớ
  // câu 131 là part nào.
  const byPart = new Map<number, ClientQuestion[]>()
  for (const q of questions) {
    const list = byPart.get(q.part)
    if (list) list.push(q)
    else byPart.set(q.part, [q])
  }

  return (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-semibold">Danh sách câu</h2>
        <p className="text-muted-foreground text-xs">
          <span className="text-foreground font-semibold">{answeredCount}</span>
          {' / '}
          {questions.length}
        </p>
      </div>

      {[...byPart.entries()].map(([part, list]) => (
        <div key={part}>
          <p className="text-muted-foreground mb-1.5 text-xs font-semibold">Part {part}</p>
          <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-6">
            {list.map((q) => {
              const answered = answers[q.id] !== undefined
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => onJump(q.question_no)}
                  aria-label={`Câu ${q.question_no}${answered ? ' (đã trả lời)' : ' (chưa trả lời)'}`}
                  className={cn(
                    'flex h-8 items-center justify-center rounded border text-xs font-medium transition-colors',
                    'focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none',
                    answered
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border text-muted-foreground hover:bg-accent',
                  )}
                >
                  {q.question_no}
                </button>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}
