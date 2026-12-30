import { lazy, Suspense } from 'react'
import { FilterChip } from '@/components/filter-chip'
import { ErrorNote } from '../components/error-note'
import type { ScoreBucket } from './stats-schema'
import { useScoreTrend } from './use-class-analytics'

const ClassScoreTrendChart = lazy(() => import('./class-score-trend-chart'))

const BUCKETS: { value: ScoreBucket; label: string }[] = [
  { value: 'week', label: 'Theo tuần' },
  { value: 'month', label: 'Theo tháng' },
]

type Props = {
  classId: string
  days: number | null
  bucket: ScoreBucket
  onBucketChange: (bucket: ScoreBucket) => void
}

export function ClassScoreTrend({ classId, days, bucket, onBucketChange }: Props) {
  const trend = useScoreTrend(classId, days, bucket)
  return (
    <section className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Xu hướng điểm</h2>
        <div role="tablist" aria-label="Gộp điểm theo" className="flex gap-2">
          {BUCKETS.map((b) => (
            <FilterChip key={b.value} active={bucket === b.value} onClick={() => onBucketChange(b.value)}>
              {b.label}
            </FilterChip>
          ))}
        </div>
      </div>
      <p className="text-muted-foreground text-sm">
        Điểm trung bình các bài full test. Mỗi học viên tính một lần trong mỗi mốc, dù làm nhiều bài. Chỉ tính
        học viên đang ở lớp.
      </p>
      <ErrorNote error={trend.error} fallback="Không tải được xu hướng điểm." />
      {trend.isPending && <p className="text-muted-foreground text-sm">Đang tải…</p>}
      {trend.data?.length === 0 && (
        <p className="text-muted-foreground py-6 text-center text-sm">Chưa có bài full test nào trong khoảng này.</p>
      )}
      {trend.data && trend.data.length > 0 && (
        <div aria-busy={trend.isPlaceholderData} className={trend.isPlaceholderData ? 'opacity-60' : undefined}>
          <Suspense fallback={<div className="h-72" />}>
            <ClassScoreTrendChart points={trend.data} bucket={bucket} />
          </Suspense>
        </div>
      )}
    </section>
  )
}
