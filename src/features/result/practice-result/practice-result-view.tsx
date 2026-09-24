/**
 * Trang kết quả luyện tập — DÙNG CHUNG cho: ngay sau khi nộp
 * (`practice-review.tsx`), `/history/:attemptId` (`practice-attempt-detail-view.tsx`),
 * và (phase 05) trang GV (phase 03, Overview).
 *
 * THUẦN presentational: nhận `result` đã tải sẵn qua props, KHÔNG tự gọi
 * `identityToken`/`practice-api.ts`, KHÔNG import `features/teacher` hay
 * `@tanstack/react-query` — CLAUDE.md §7 (TanStack Query CHỈ trong `/teacher`), và
 * để phase 05 tái dùng được mà không kéo theo bất cứ giả định nào về CÁCH `result`
 * được tải.
 */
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
  /** Nút hành động riêng của nơi gọi (vd "Luyện lại" / "Về danh sách") — đặt NGAY
   *  dưới thẻ tổng, TRƯỚC bảng phân tích/đáp án. */
  actions?: ReactNode
}

export function PracticeResultView({ result, actions }: Props) {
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
      />
    </div>
  )
}
