import { ListeningPlayer } from '@/components/listening-player/listening-player'
import { Button } from '@/components/ui/button'
import { mediaUrl } from '@/features/exam/exam-api'
import { QuestionGroup } from '@/features/exam/components/question-group'
import { ReviewGroupCard } from '@/features/result/components/review-group-card'
import type { AnswerMap, AnswerOption } from '@/features/exam/answer-storage'
import type { ClientQuestion } from '@/features/exam/exam-types'
import type { StudyCheckResult, StudyGroup } from '../practice-study-types'
import { canCheck, toReviewGroup, toReviewQuestions } from '../study-session-logic'

type Props = {
  examId: string
  group: StudyGroup
  questions: ClientQuestion[]
  answers: AnswerMap
  checked: StudyCheckResult | null
  checkError: string | null
  checking: boolean
  isLast: boolean
  onSelect: (questionId: string, option: AnswerOption) => void
  onCheck: () => void
  onSkip: () => void
  onNext: () => void
  // Slot in the sticky bar where the teacher toolbar portals in.
  toolbarSlotRef?: (el: HTMLElement | null) => void
}

export function StudyGroupStep(p: Props) {
  const { group, questions, checked } = p

  return (
    <div className="space-y-3">
      <div className="bg-background sticky top-0 z-40 space-y-2 pb-2 not-has-[>:not(:empty)]:hidden">
        <div ref={p.toolbarSlotRef} className="empty:hidden" />
        {group.audio_path !== null && (
          // One player for both phases: it stays mounted through "Kiểm tra" so audio is not restarted.
          <div className="border-border bg-card rounded-xl border p-3">
            <ListeningPlayer
              key={group.id}
              src={mediaUrl(group.audio_path)}
              durationHint={group.audio_duration_seconds ?? undefined}
            />
          </div>
        )}
      </div>

      {checked ? (
        <ReviewGroupCard
          group={toReviewGroup(group, checked.transcript)}
          items={toReviewQuestions(questions, checked)}
          registerRef={() => {}}
          examId={p.examId}
        />
      ) : (
        <QuestionGroup group={group} questions={questions} answers={p.answers} onSelect={p.onSelect} />
      )}

      {p.checkError && (
        <p role="alert" className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">
          {p.checkError}
        </p>
      )}

      <div className="flex justify-end gap-2">
        {checked ? (
          <Button type="button" onClick={p.onNext}>
            {p.isLast ? 'Xong' : 'Tiếp'}
          </Button>
        ) : (
          <>
            <Button type="button" variant="outline" onClick={p.onSkip} disabled={p.checking}>
              Bỏ qua
            </Button>
            <Button type="button" onClick={p.onCheck} disabled={p.checking || !canCheck(questions, p.answers)}>
              {p.checking ? 'Đang kiểm tra…' : 'Kiểm tra'}
            </Button>
          </>
        )}
      </div>
    </div>
  )
}
