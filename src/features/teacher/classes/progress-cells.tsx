import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import type { DataColumn } from '../table/data-table'
import type { ClassProgressRow } from '../use-classes'
import { ActivityStatus, LatestScore } from './progress-cell-parts'
import { PROGRESS_COLUMNS, type ProgressColumnKey } from './progress-columns'
import { StudentGoalEditor } from './student-goal-editor'

const formatDay = (iso: string | null) => (iso === null ? '—' : new Date(iso).toLocaleDateString('vi-VN'))

const CELLS: Record<ProgressColumnKey, (row: ClassProgressRow) => ReactNode> = {
  last_activity: (r) => formatDay(r.last_activity_at),
  active_days: (r) => r.active_days_7,
  latest_total: (r) => <LatestScore row={r} />,
  goal: (r) => <StudentGoalEditor studentId={r.student_id} name={r.full_name} target={r.target_total} />,
  assignments: (r) => (
    <>
      {r.assignments_total === 0 ? '—' : `${r.assignments_done}/${r.assignments_total}`}
      {r.overdue_assignments > 0 && <p className="text-destructive text-xs">{r.overdue_assignments} quá hạn</p>}
    </>
  ),
  status: (r) => <ActivityStatus row={r} />,
  overdue: (r) => <span className={cn(r.overdue_assignments > 0 && 'text-destructive font-medium')}>{r.overdue_assignments}</span>,
  full_tests: (r) => r.full_tests,
  best_total: (r) => r.best_total ?? '—',
  part_attempts: (r) => r.part_attempts,
  study_answered: (r) => r.study_answered,
  dictation_attempts: (r) => r.dictation_attempts,
}

const LEFT_ALIGNED: readonly ProgressColumnKey[] = ['last_activity', 'status']

export const progressCells = (visible: readonly ProgressColumnKey[]): DataColumn<ClassProgressRow>[] =>
  PROGRESS_COLUMNS.filter((c) => visible.includes(c.key)).map(({ key, label }) => ({
    key,
    header: label,
    className: LEFT_ALIGNED.includes(key) ? undefined : 'text-right tabular-nums',
    render: CELLS[key],
  }))
