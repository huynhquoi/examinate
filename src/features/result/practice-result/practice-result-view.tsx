import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { PracticeResult } from '@/features/practice/practice-types'
import { AnswerGrid } from './answer-grid'
import { PartAnalysisTable } from './part-analysis-table'
import { QuestionDetailSheet } from './question-detail-sheet'
import { ResultOutcomeCards } from './result-outcome-cards'
import { ResultSummaryCard } from './result-summary-card'
import { summarizePracticeResult } from './summarize-practice-result'

type Props = {
  result: PracticeResult
  actions?: ReactNode
  // Off when a teacher reads a student's attempt: saved words would land in the teacher's own list.
  canSaveVocab?: boolean
}

export function PracticeResultView({ result, actions, canSaveVocab = true }: Props) {
  const summary = useMemo(() => summarizePracticeResult(result.questions), [result.questions])
  const [detailQuestionId, setDetailQuestionId] = useState<string | null>(null)

  const detailQuestion = result.questions.find((q) => q.id === detailQuestionId) ?? null
  const detailGroup = detailQuestion
    ? (result.groups.find((g) => g.id === detailQuestion.group_id) ?? null)
    : null
  const detailItems = detailGroup
    ? result.questions.filter((q) => q.group_id === detailGroup.id)
    : []

  return (
    <div className="w-full space-y-4">
      <ResultSummaryCard
        summary={summary}
        score={result.score}
        scope={result.scope}
        durationSeconds={result.durationSeconds}
      />
      <ResultOutcomeCards summary={summary} />

      {actions}

      <PartAnalysisTable byPart={summary.byPart} questions={result.questions} />
      <AnswerGrid questions={result.questions} onOpenDetail={setDetailQuestionId} />

      <QuestionDetailSheet
        open={detailQuestionId !== null}
        onOpenChange={(open) => {
          if (!open) setDetailQuestionId(null)
        }}
        group={detailGroup}
        items={detailItems}
        examId={canSaveVocab ? result.examId : undefined}
      />
    </div>
  )
}
