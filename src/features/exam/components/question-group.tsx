/**
 * Render MỘT group — mọi part, KHÔNG if-else theo part.
 *
 * Đó là lý do schema cho mọi part đi qua `question_groups`, kể cả group 1 câu
 * (§4). Part 5 chỉ là group có một câu và không có passage; Part 7 là group có
 * passage và n câu. Cùng một component.
 *
 * Nếu phiên sau thấy cần `if (part === X)` ở đây thì gần như chắc chắn thứ cần
 * sửa là dữ liệu hoặc importer, không phải component này.
 */
import type { AnswerMap, AnswerOption } from '../answer-storage'
import type { ClientGroup, ClientQuestion } from '../exam-types'
import { AnswerOptions } from './answer-options'
import { PassagePanel } from './passage-panel'

type Props = {
  group: ClientGroup
  questions: ClientQuestion[]
  answers: AnswerMap
  onSelect: (questionId: string, option: AnswerOption) => void
  /** Để `question-navigator` cuộn tới được. */
  registerRef?: (questionNo: number, el: HTMLElement | null) => void
}

export function QuestionGroup({ group, questions, answers, onSelect, registerRef }: Props) {
  const hasContext = group.passages.length > 0 || group.image_path !== null

  return (
    <section
      aria-label={`Part ${group.part}, câu ${questions[0]?.question_no}–${questions[questions.length - 1]?.question_no}`}
      className="border-border bg-card rounded-xl border p-4 sm:p-6"
    >
      {/*
        Passage bên trên, câu hỏi bên dưới trên mobile; hai cột trên desktop.
        Part 7 double passage đọc rất mệt nếu phải cuộn qua lại giữa đoạn và câu —
        hai cột giữ cả hai trong tầm mắt.
      */}
      <div className={hasContext ? 'grid gap-6 lg:grid-cols-2' : ''}>
        {hasContext && (
          <PassagePanel
            passages={group.passages}
            imagePath={group.image_path}
            part={group.part}
          />
        )}

        <div className="space-y-6">
          {questions.map((q) => (
            <div
              key={q.id}
              ref={(el) => registerRef?.(q.question_no, el)}
              // `scroll-mt` để header dính không che mất câu vừa nhảy tới.
              className="scroll-mt-24"
            >
              <div className="mb-3 flex items-baseline gap-2">
                <span className="bg-muted text-muted-foreground rounded px-2 py-0.5 text-sm font-semibold">
                  {q.question_no}
                </span>
                {q.question_text && (
                  <p className="text-sm leading-relaxed whitespace-pre-wrap">
                    {q.question_text}
                  </p>
                )}
              </div>

              <AnswerOptions
                question={q}
                selected={answers[q.id]}
                onSelect={(option) => onSelect(q.id, option)}
              />
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
