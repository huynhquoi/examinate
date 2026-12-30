import { CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  ChartTooltipLabel,
  ChartTooltipRow,
  type ChartConfig,
} from '@/components/ui/chart'
import { DataTable, type DataColumn } from '../table/data-table'
import type { ScoreBucket } from './stats-schema'
import type { ScoreTrendPoint } from './use-class-analytics'

const SERIES = [
  { key: 'avg_total', label: 'Tổng', color: 'var(--activity-exam)' },
  { key: 'avg_listening', label: 'Nghe', color: 'var(--activity-study)' },
  { key: 'avg_reading', label: 'Đọc', color: 'var(--activity-dictation)' },
] as const

const chartConfig: ChartConfig = Object.fromEntries(
  SERIES.map((s) => [s.key, { label: s.label, color: s.color }]),
)
const TICK = { fill: 'var(--color-muted-foreground)', fontSize: 11 }
const NUMBER_CLASS = 'text-right tabular-nums'

function bucketLabel(start: string, bucket: ScoreBucket) {
  const [year, month, day] = start.split('-')
  return bucket === 'month' ? `${month}/${year}` : `${day}/${month}`
}

const bucketTitle = (start: string, bucket: ScoreBucket) =>
  bucket === 'month'
    ? `Tháng ${bucketLabel(start, bucket)}`
    : `Tuần từ ${bucketLabel(start, bucket)}/${start.slice(0, 4)}`

export default function ClassScoreTrendChart({ points, bucket }: { points: ScoreTrendPoint[]; bucket: ScoreBucket }) {
  const columns: DataColumn<ScoreTrendPoint>[] = [
    { key: 'bucket', header: bucket === 'month' ? 'Tháng' : 'Tuần', render: (p) => bucketTitle(p.bucket_start, bucket) },
    ...SERIES.map((s) => ({
      key: s.key,
      header: s.label,
      className: NUMBER_CLASS,
      render: (p: ScoreTrendPoint) => p[s.key] ?? '—',
    })),
    { key: 'students', header: 'Học viên', className: NUMBER_CLASS, render: (p) => p.students },
    { key: 'attempts', header: 'Bài nộp', className: NUMBER_CLASS, render: (p) => p.attempts },
  ]

  return (
    <div className="space-y-2">
      <ul className="text-muted-foreground flex flex-wrap gap-4 text-sm">
        {SERIES.map((s) => (
          <li key={s.key} className="flex items-center gap-1.5">
            <span aria-hidden className="h-0.5 w-4 rounded-full" style={{ backgroundColor: s.color }} />
            {s.label}
          </li>
        ))}
      </ul>
      <ChartContainer config={chartConfig} className="h-64 w-full">
        <LineChart data={points} margin={{ top: 8, right: 24, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--color-border)" strokeDasharray="0" />
          <XAxis
            dataKey="bucket_start"
            tickFormatter={(start: string) => bucketLabel(start, bucket)}
            tickLine={false}
            axisLine={{ stroke: 'var(--color-border)' }}
            tick={TICK}
          />
          <YAxis domain={[0, 990]} ticks={[0, 250, 500, 750, 990]} tickLine={false} axisLine={false} width={40} tick={TICK} />
          <ChartTooltip
            content={
              <ChartTooltipContent
                renderRows={(items) => {
                  const point = items[0].payload as ScoreTrendPoint
                  return (
                    <>
                      <ChartTooltipLabel>{bucketTitle(point.bucket_start, bucket)}</ChartTooltipLabel>
                      {SERIES.map((s) => (
                        <ChartTooltipRow key={s.key} color={s.color} label={s.label} value={point[s.key] ?? '—'} />
                      ))}
                      <p className="text-muted-foreground mt-1 text-xs">
                        {point.students} học viên, {point.attempts} bài
                      </p>
                    </>
                  )
                }}
              />
            }
          />
          {SERIES.map((s) => (
            <Line
              key={s.key}
              type="monotone"
              dataKey={s.key}
              stroke={s.color}
              strokeWidth={2}
              dot={{ r: 4, fill: s.color, strokeWidth: 2, stroke: 'var(--color-card)' }}
              activeDot={{ r: 5 }}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ChartContainer>
      <DataTable
        caption="Điểm trung bình theo mốc"
        columns={columns}
        rows={[...points].reverse()}
        rowKey={(p) => p.bucket_start}
        loading={false}
        error={null}
        emptyText=""
        stickyHeader={{ listKey: bucket }}
      />
    </div>
  )
}
