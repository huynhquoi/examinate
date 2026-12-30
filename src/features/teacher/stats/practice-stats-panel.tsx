import { useState } from 'react'
import { ErrorNote } from '../components/error-note'
import { useIsAdmin } from '../staff-role'
import { useTableParams } from '../table/use-table-params'
import { AttemptModeSelect } from './attempt-mode-select'
import { ClassScoreTrend } from './class-score-trend'
import { ExamStatsTable } from './exam-stats-table'
import { PartAccuracyTable } from './part-accuracy-table'
import { PartMatrix } from './part-matrix'
import { QuestionChoicesDialog } from './question-choices-dialog'
import { QuestionDetailSheet } from './question-detail-sheet'
import { DaysFilter, StatsClassFilter, WrongRateFilters } from './stats-filters'
import { defaultMin, STATS_SCHEMA, type AttemptMode } from './stats-schema'
import type { ClassScope } from './use-class-analytics'
import { useStatsOverview, useWrongRate, type StatsScope, type WrongRow } from './use-practice-stats-filtered'
import { WrongRateTable } from './wrong-rate-table'

type Props = { classId?: string; showClassFilter?: boolean }

export function PracticeStatsPanel({ classId, showClassFilter = false }: Props) {
  const { state, update } = useTableParams(STATS_SCHEMA)
  const { filters } = state
  const isAdmin = useIsAdmin()
  const [opened, setOpened] = useState<WrongRow | null>(null)

  const selectedClass = classId ?? (showClassFilter ? filters.class : null)
  const days = filters.days === null ? null : Number(filters.days)
  // The mode selector exists only for one class, so "every student" always counts every attempt.
  const mode = selectedClass === null ? null : (filters.mode as AttemptMode | null)
  const scope: StatsScope = { classId: selectedClass, days, mode }
  const classScope: ClassScope | null = selectedClass === null ? null : { classId: selectedClass, days, mode }
  const minAnswered = Number(filters.min ?? defaultMin(mode))
  const overview = useStatsOverview(scope)
  const wrong = useWrongRate(scope, filters.part === null ? null : Number(filters.part), minAnswered)
  const data = overview.data
  const stale = overview.isPlaceholderData

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-3">
          <DaysFilter filters={filters} onChange={update} />
          {showClassFilter && <StatsClassFilter filters={filters} onChange={update} />}
          {classScope && <AttemptModeSelect value={mode} onChange={(m) => update({ filters: { mode: m } })} />}
        </div>
        {isAdmin && <p className="text-muted-foreground text-sm">Chỉ tính bài Thi thử của các đề do bạn tạo.</p>}
        {mode !== null && (
          <p className="text-muted-foreground text-sm">
            Mỗi học viên chỉ tính lần trả lời {mode === 'first' ? 'đầu tiên' : 'gần nhất'} của từng câu trong khoảng thời
            gian này. Số bài nộp, xu hướng điểm và bảng theo đề vẫn tính mọi lượt.
          </p>
        )}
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
          {classScope && (
            <>
              <ClassScoreTrend
                classId={classScope.classId}
                days={days}
                bucket={filters.bucket === 'month' ? 'month' : 'week'}
                onBucketChange={(b) => update({ filters: { bucket: b === 'month' ? b : null } })}
              />
              <PartMatrix scope={classScope} />
            </>
          )}
          <section className="space-y-2">
            <h2 className="font-semibold">Theo Part</h2>
            <PartAccuracyTable rows={data.parts} stale={stale} />
          </section>
          <section className="space-y-2">
            <h2 className="font-semibold">Theo đề</h2>
            <ExamStatsTable rows={data.exams} stale={stale} />
          </section>
          <section className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold">{classScope ? 'Câu hỏi cần chữa bài' : 'Câu hay sai'}</h2>
              <WrongRateFilters filters={filters} mode={mode} onChange={update} />
            </div>
            <WrongRateTable
              rows={wrong.data}
              loading={wrong.isPending}
              stale={wrong.isPlaceholderData}
              error={wrong.error}
              minAnswered={minAnswered}
              showStudents={classScope !== null}
              perStudent={mode !== null}
              onOpen={setOpened}
            />
          </section>
        </>
      )}
      {opened !== null &&
        (classScope ? (
          <QuestionDetailSheet scope={classScope} question={opened} onClose={() => setOpened(null)} />
        ) : (
          <QuestionChoicesDialog scope={scope} row={opened} onClose={() => setOpened(null)} />
        ))}
    </div>
  )
}
