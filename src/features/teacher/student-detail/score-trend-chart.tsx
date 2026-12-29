import { CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  ChartTooltipLabel,
  ChartTooltipRow,
  type ChartConfig,
} from '@/components/ui/chart'
import { formatDateTime } from '../assignments/assignment-status'
import type { ScorePoint } from './use-student-detail'

const chartConfig: ChartConfig = { total: { label: 'Tổng điểm', color: 'var(--chart-1)' } }
const TICK = { fill: 'var(--color-muted-foreground)', fontSize: 11 }

type Props = {
  points: ScorePoint[]
  // Full tests submitted before the first point, so the numbering stays true past 20.
  skipped: number
}

export default function ScoreTrendChart({ points, skipped }: Props) {
  const data = points.map((p, i) => ({ ...p, turn: `Lượt ${skipped + i + 1}` }))

  return (
    <ChartContainer config={chartConfig} className="h-64 w-full">
      <LineChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--color-border)" strokeDasharray="0" />
        <XAxis dataKey="turn" tickLine={false} axisLine={{ stroke: 'var(--color-border)' }} tick={TICK} />
        <YAxis domain={[0, 990]} ticks={[0, 250, 500, 750, 990]} tickLine={false} axisLine={false} width={40} tick={TICK} />
        <ChartTooltip
          content={
            <ChartTooltipContent
              renderRows={(items, label) => {
                const point = items[0].payload as ScorePoint
                return (
                  <>
                    <ChartTooltipLabel>{label}</ChartTooltipLabel>
                    <ChartTooltipRow color="var(--chart-1)" label="Tổng điểm" value={String(point.total)} />
                    <p className="text-muted-foreground mt-1 text-xs">
                      Nghe {point.listening} · Đọc {point.reading}
                    </p>
                    <p className="text-muted-foreground text-xs">{point.exam_title}</p>
                    <p className="text-muted-foreground text-xs">{formatDateTime(point.submitted_at)}</p>
                  </>
                )
              }}
            />
          }
        />
        <Line
          type="monotone"
          dataKey="total"
          stroke="var(--color-total)"
          strokeWidth={2}
          dot={{ r: 4, fill: 'var(--color-total)', strokeWidth: 2, stroke: 'var(--color-card)' }}
          activeDot={{ r: 5 }}
        />
      </LineChart>
    </ChartContainer>
  )
}
