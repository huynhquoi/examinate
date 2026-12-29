import { lazy, Suspense } from 'react'
import { BookOpen, Brain, CalendarClock, CircleCheckBig, Clock, Gauge } from 'lucide-react'
import { REVIEW_RATINGS } from '@/features/vocab/review-ratings'
import { dayLabel } from '../overview/activity-series'
import { OverviewCard, QueryBlock } from '../overview/overview-card'
import { toPercent } from '../stats/stats-schema'
import { StatTiles } from './stat-tiles'
import { useStudentVocab, type StudentVocab } from './use-student-detail'

const DueDaysChart = lazy(() => import('./due-days-chart'))
const MIN_REVIEWS = 20

function Ratings({ ratings }: { ratings: number[] }) {
  const total = ratings.reduce((sum, n) => sum + n, 0)
  return (
    <>
      {total < MIN_REVIEWS ? (
        <p className="text-muted-foreground text-sm">
          Chưa đủ dữ liệu: mới có {total} lượt ôn được lưu mức nhớ, cần ít nhất {MIN_REVIEWS}.
        </p>
      ) : (
        <ul className="space-y-4">
          {REVIEW_RATINGS.map(({ rating, label }) => {
            const count = ratings[rating - 1]
            const percent = toPercent(count, total)
            return (
              <li key={rating} className="flex items-center gap-3 text-sm">
                <span className="w-12 shrink-0 font-medium">{label}</span>
                <span aria-hidden className="bg-muted h-2 min-w-0 grow overflow-hidden rounded-full">
                  <span className="bg-primary-ink block h-full rounded-full" style={{ width: `${percent}%` }} />
                </span>
                <span className="w-24 shrink-0 text-right tabular-nums">
                  <span className="font-semibold">{percent}%</span>{' '}
                  <span className="text-muted-foreground text-xs">({count} lượt)</span>
                </span>
              </li>
            )
          })}
        </ul>
      )}
      <p className="text-muted-foreground mt-4 text-xs">
        Mức em tự chọn khi ôn. Các lượt ôn trước khi có tính năng này không lưu mức nên không tính.
      </p>
    </>
  )
}

function DueDays({ days }: { days: StudentVocab['due_days'] }) {
  if (days.every((d) => d.count === 0)) {
    return <p className="text-muted-foreground text-sm">Không có từ nào đến hạn trong 7 ngày tới.</p>
  }
  return (
    <>
      <Suspense fallback={<div className="h-56" />}>
        <DueDaysChart days={days} />
      </Suspense>
      <ul className="sr-only">
        {days.map(({ day, count }) => (
          <li key={day}>
            {dayLabel(day)}: {count} từ
          </li>
        ))}
      </ul>
      <p className="text-muted-foreground mt-4 text-xs">Hôm nay gồm cả từ đã quá hạn từ trước.</p>
    </>
  )
}

export function VocabTab({ studentId }: { studentId: string }) {
  const vocab = useStudentVocab(studentId)
  return (
    <QueryBlock query={vocab} fallback="Không tải được số liệu từ vựng.">
      {(data) => (
        <div className="space-y-4">
          <StatTiles
            tiles={[
              { label: 'Tổng số từ', icon: BookOpen, value: String(data.total), note: 'Trong sổ từ của em' },
              { label: 'Đến hạn', icon: Clock, value: String(data.due), note: 'Cần ôn ngay bây giờ' },
              { label: 'Đang học', icon: Brain, value: String(data.learning), note: 'Chưa nhớ lâu' },
              { label: 'Đã nhớ', icon: CircleCheckBig, value: String(data.remembered), note: 'Khoảng ôn đã giãn dài' },
            ]}
          />
          <div className="grid gap-4 lg:grid-cols-2">
            <OverviewCard id="student-due" title="Lịch ôn 7 ngày tới" icon={CalendarClock}>
              <DueDays days={data.due_days} />
            </OverviewCard>
            <OverviewCard id="student-ratings" title="Mức nhớ khi ôn" icon={Gauge}>
              <Ratings ratings={data.ratings} />
            </OverviewCard>
          </div>
        </div>
      )}
    </QueryBlock>
  )
}
