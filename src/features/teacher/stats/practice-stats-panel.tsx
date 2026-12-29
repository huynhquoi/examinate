import { useState } from 'react'
import { ErrorNote } from '../components/error-note'
import { PracticeExamsAttemptsChart } from '../components/practice-exams-attempts-chart'
import { useTableParams } from '../table/use-table-params'
import { ExamStatsTable } from './exam-stats-table'
import { PartAccuracyTable } from './part-accuracy-table'
import { QuestionChoicesDialog } from './question-choices-dialog'
import { DaysFilter, StatsClassFilter, WrongRateFilters } from './stats-filters'
import { DEFAULT_MIN, STATS_SCHEMA } from './stats-schema'
import { useStatsOverview, useWrongRate, type StatsScope, type WrongRow } from './use-practice-stats-filtered'
import { WrongRateTable } from './wrong-rate-table'

type Props = { classId?: string; showClassFilter?: boolean }

export function PracticeStatsPanel({ classId, showClassFilter = false }: Props) {
  const { state, update } = useTableParams(STATS_SCHEMA)
  const { filters } = state
  const [opened, setOpened] = useState<WrongRow | null>(null)

  const scope: StatsScope = {
    classId: classId ?? (showClassFilter ? filters.class : null),
    days: filters.days === null ? null : Number(filters.days),
  }
  const minAnswered = Number(filters.min ?? DEFAULT_MIN)
  const overview = useStatsOverview(scope)
  const wrong = useWrongRate(scope, filters.part === null ? null : Number(filters.part), minAnswered)
  const data = overview.data
  const stale = overview.isPlaceholderData

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <DaysFilter filters={filters} onChange={update} />
        {showClassFilter && <StatsClassFilter filters={filters} onChange={update} />}
      </div>

      <ErrorNote error={overview.error} fallback="Không tải được thống kê." />
      {overview.isPending && <p className="text-muted-foreground text-sm">Đang tải…</p>}
      {data?.attempts === 0 && (
        <p className="text-muted-foreground py-6 text-center text-sm">Chưa có bài Thi thử nào được nộp trong khoảng này.</p>
      )}
      {data && data.attempts > 0 && (
        <>
          <p className="text-sm">
            <strong className="tabular-nums">{data.attempts.toLocaleString('vi-VN')}</strong> bài Thi thử đã nộp, của{' '}
            <strong className="tabular-nums">{data.students.toLocaleString('vi-VN')}</strong> học viên.
          </p>
          <section className="space-y-2">
            <h2 className="font-semibold">Theo Part</h2>
            <PartAccuracyTable rows={data.parts} stale={stale} />
          </section>
          <section className="space-y-2">
            <h2 className="font-semibold">Theo đề</h2>
            <PracticeExamsAttemptsChart rows={data.exams} />
            <ExamStatsTable rows={data.exams} stale={stale} />
          </section>
          <section className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold">Câu hay sai</h2>
              <WrongRateFilters filters={filters} onChange={update} />
            </div>
            <WrongRateTable
              rows={wrong.data}
              loading={wrong.isPending}
              stale={wrong.isPlaceholderData}
              error={wrong.error}
              minAnswered={minAnswered}
              onOpen={setOpened}
            />
          </section>
        </>
      )}
      {opened !== null && <QuestionChoicesDialog scope={scope} row={opened} onClose={() => setOpened(null)} />}
    </div>
  )
}
