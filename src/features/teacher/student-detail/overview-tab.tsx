import { lazy, Suspense } from 'react'
import { ChartLine, Target } from 'lucide-react'
import { OverviewCard, QueryBlock } from '../overview/overview-card'
import { OverviewParts } from '../overview/overview-parts'
import { ActivityCalendarCard } from './activity-calendar'
import { OverviewTiles } from './overview-tiles'
import { useStudentOverview } from './use-student-detail'

const ScoreTrendChart = lazy(() => import('./score-trend-chart'))

export function OverviewTab({ studentId }: { studentId: string }) {
  const overview = useStudentOverview(studentId)

  return (
    <div className="space-y-4">
      <QueryBlock query={overview} fallback="Không tải được số liệu của học viên.">
        {(data) => (
          <div className="space-y-4">
            <OverviewTiles data={data} />
            <div className="grid gap-4 lg:grid-cols-2">
              <OverviewCard id="student-trend" title="Xu hướng điểm" icon={ChartLine}>
                {data.trend.length === 0 ? (
                  <p className="text-muted-foreground text-sm">
                    Biểu đồ hiện khi em nộp lượt Thi thử cả đề đầu tiên. Lượt theo Part không có điểm quy đổi.
                  </p>
                ) : (
                  <>
                    <Suspense fallback={<div className="h-64" />}>
                      <ScoreTrendChart points={data.trend} skipped={data.submitted_full - data.trend.length} />
                    </Suspense>
                    <p className="text-muted-foreground mt-4 text-xs">
                      Chỉ tính lượt Thi thử cả đề, nhiều nhất 20 lượt gần nhất.
                    </p>
                  </>
                )}
              </OverviewCard>
              <OverviewCard id="student-parts" title="Độ chính xác theo Part" icon={Target}>
                <OverviewParts parts={data.parts.map((p) => ({ part: p.part, answered: p.total, correct: p.correct }))} />
              </OverviewCard>
            </div>
          </div>
        )}
      </QueryBlock>
      <ActivityCalendarCard studentId={studentId} />
    </div>
  )
}
