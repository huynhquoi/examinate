import { useMemo } from 'react'
import { Activity, ClipboardCheck, ClipboardList, Users } from 'lucide-react'
import { ErrorNote } from '../components/error-note'
import { PartAccuracyTable } from '../stats/part-accuracy-table'
import { useIsAdmin } from '../staff-role'
import { UnmarkedSessions } from '../schedule/unmarked-sessions'
import { useStatsOverview, useWrongRate } from '../stats/use-practice-stats-filtered'
import { StatTiles } from '../student-detail/stat-tiles'
import { useClassOverview } from '../use-classes'
import { ClassAssignmentsWatch } from './class-assignments-watch'
import { ClassTeachingHints } from './class-teaching-hints'
import { ClassTodoList } from './class-todo-list'
import { MIN_QUESTION_ANSWERS } from './teaching-hints'

export function ClassOverviewPanel({ classId }: { classId: string }) {
  const scope = useMemo(() => ({ classId, days: null }), [classId])
  const { data, error, isPending } = useClassOverview(classId)
  const stats = useStatsOverview(scope)
  const isAdmin = useIsAdmin()
  const wrong = useWrongRate(scope, null, MIN_QUESTION_ANSWERS)

  if (isPending) return <p className="text-muted-foreground text-sm">Đang tải…</p>
  if (!data) return <ErrorNote error={error} fallback="Không tải được tổng quan lớp." />

  const count = (n: number) => n.toLocaleString('vi-VN')
  return (
    <div className="space-y-4">
      <ErrorNote error={error} fallback="Không tải lại được tổng quan lớp." />
      <StatTiles
        tiles={[
          {
            label: 'Học viên',
            icon: Users,
            value: count(data.students),
            note: data.noAccount > 0 ? `${data.noAccount} em chưa có tài khoản` : 'Tất cả đã có tài khoản',
          },
          { label: 'Có học', icon: Activity, value: count(data.active), note: 'Học viên có học trong 7 ngày qua' },
          { label: 'Bài nộp', icon: ClipboardCheck, value: count(data.submissions), note: 'Bài Thi thử nộp trong 7 ngày qua' },
          { label: 'Bài giao đang mở', icon: ClipboardList, value: count(data.openAssignments), note: 'Chưa tới hạn' },
        ]}
      />
      <UnmarkedSessions classId={classId} />
      <div className="grid gap-4 lg:grid-cols-2">
        <ClassTodoList overview={data} />
        <ClassAssignmentsWatch overview={data} />
      </div>
      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold">Năng lực theo Part</h2>
          {isAdmin && <p className="text-muted-foreground text-xs">Chỉ tính bài Thi thử của các đề do bạn tạo.</p>}
        </div>
        {stats.isPending && <p className="text-muted-foreground text-sm">Đang tải…</p>}
        <ErrorNote error={stats.error} fallback="Không tải được năng lực theo Part." />
        {stats.data && <PartAccuracyTable rows={stats.data.parts} stale={stats.isPlaceholderData} />}
      </section>
      <ErrorNote error={wrong.error} fallback="Không tải được câu sai nhiều nhất." />
      {stats.data && wrong.data && <ClassTeachingHints parts={stats.data.parts} wrong={wrong.data} />}
    </div>
  )
}
