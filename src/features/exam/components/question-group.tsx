import { MediaScrollPanel } from '@/components/media-scroll-panel'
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
      <div className={hasContext ? 'grid gap-6 lg:grid-cols-2' : 'max-w-3xl'}>
        {hasContext && (
          <MediaScrollPanel className="lg:sticky lg:top-20 lg:max-h-[calc(100dvh-12rem)] lg:self-start">
            <PassagePanel
              passages={group.passages}
              imagePath={group.image_path}
              part={group.part}
            />
          </MediaScrollPanel>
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
