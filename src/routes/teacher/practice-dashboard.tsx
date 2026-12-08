import { PracticeExamsAttemptsChart } from '@/features/teacher/components/practice-exams-attempts-chart'
import { PracticeOverviewTable } from '@/features/teacher/components/practice-overview-table'
import { PracticeTopWrongChart } from '@/features/teacher/components/practice-top-wrong-chart'
import { PracticeTopWrongTable } from '@/features/teacher/components/practice-top-wrong-table'
import {
  usePracticeDashboardOverview,
  usePracticeTopWrongQuestions,
} from '@/features/teacher/use-practice-dashboard'

const errMsg = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback)

export function TeacherPracticeDashboard() {
  const overview = usePracticeDashboardOverview()
  const topWrong = usePracticeTopWrongQuestions(10)
  const wrongRows = topWrong.data?.filter((r) => r.times_wrong > 0)

  return (
    <div className="w-full space-y-6">
      <h1 className="text-xl font-bold">Luyện tập</h1>

      <section className="space-y-2">
        <h2 className="text-sm font-medium">Mọi đề</h2>
        {overview.isPending && <p className="text-muted-foreground text-sm">Đang tải…</p>}
        {overview.isError && (
          <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">
            {errMsg(overview.error, 'Không tải được danh sách đề.')}
          </p>
        )}
        {overview.data && (
          <>
            <PracticeExamsAttemptsChart rows={overview.data} />
            <PracticeOverviewTable rows={overview.data} />
          </>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-medium">Top câu hay sai toàn hệ thống</h2>
        {topWrong.isPending && <p className="text-muted-foreground text-sm">Đang tải…</p>}
        {topWrong.isError && (
          <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">
            {errMsg(topWrong.error, 'Không tải được thống kê câu hay sai.')}
          </p>
        )}
        {wrongRows && (
          <>
            <PracticeTopWrongChart rows={wrongRows} />
            <PracticeTopWrongTable rows={wrongRows} />
          </>
        )}
      </section>
    </div>
  )
}
