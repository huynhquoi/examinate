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
}

export function QuestionGroup({ group, questions, answers, onSelect }: Props) {
  const hasContext = group.passages.length > 0 || group.image_path !== null

  return (
    <section
      aria-label={`Part ${group.part}, câu ${questions[0]?.question_no}–${questions[questions.length - 1]?.question_no}`}
      className="border-border bg-card rounded-xl border p-4 sm:p-6"
    >
      {/*
        CÓ passage/ảnh → hai cột trên desktop, xếp dọc trên mobile (< lg).
        Chia đôi trên điện thoại là hai cột không đọc được gì.

        KHÔNG có → một cột, và tự bó về `max-w-3xl`: câu Part 2 chỉ là "Mark your
        answer", câu Part 5 là một dòng — kéo dài hết 1152px thì mắt phải quét ngang
        cả màn hình cho một dòng chữ.
      */}
      <div className={hasContext ? 'grid gap-6 lg:grid-cols-2' : 'max-w-3xl'}>
        {hasContext && (
          /*
            DÍNH và tự cuộn: Part 7 double/triple passage dài hơn màn hình, nên nếu
            passage cuộn theo trang thì học sinh đọc tới câu 3 là đoạn văn đã trôi mất —
            đúng cái mà chia đôi định giải quyết.

            `top-20` (80px) khớp header dính (~72px) — chừa một khoảng nhỏ để passage
            không lọt xuống dưới header khi cuộn. `max-h` trừ đúng khoảng đó.
          */
          <div className="lg:sticky lg:top-20 lg:max-h-[calc(100svh-6rem)] lg:overflow-y-auto lg:pr-2">
            <PassagePanel
              passages={group.passages}
              imagePath={group.image_path}
              part={group.part}
            />
          </div>
        )}

        <div className="space-y-6">
          {questions.map((q) => (
            <div key={q.id} className="scroll-mt-24">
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
