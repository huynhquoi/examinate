import { CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  ChartTooltipLabel,
  ChartTooltipRow,
  type ChartConfig,
} from '@/components/ui/chart'
import type { PracticeAttemptRow } from '../practice-history-types'

const chartConfig: ChartConfig = {
  percent: { label: '% câu đúng', color: 'var(--chart-1)' },
}

type Row = { key: string; turn: string; percent: number; rawCorrect: number; rawTotal: number }

export function PracticeScoreTrendChart({ attempts }: { attempts: PracticeAttemptRow[] }) {
  const data: Row[] = attempts
    .filter(
      (a): a is PracticeAttemptRow & { raw_correct: number; raw_total: number } =>
        a.submitted_at !== null && a.raw_correct !== null && a.raw_total !== null && a.raw_total > 0,
    )
    .sort((a, b) => new Date(a.started_at).getTime() - new Date(b.started_at).getTime())
    .map((a, i) => ({
      key: a.attempt_id,
      turn: `Lượt ${i + 1}`,
      percent: Math.round((a.raw_correct / a.raw_total) * 100),
      rawCorrect: a.raw_correct,
      rawTotal: a.raw_total,
    }))

  return (
    <ChartContainer config={chartConfig} className="h-64 w-full">
      <LineChart data={data} margin={{ top: 8, right: 16, left: -16, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--color-border)" strokeDasharray="0" />
        <XAxis
          dataKey="turn"
          tickLine={false}
          axisLine={{ stroke: 'var(--color-border)' }}
          tick={{ fill: 'var(--color-muted-foreground)', fontSize: 11 }}
        />
        <YAxis
          domain={[0, 100]}
          tickLine={false}
          axisLine={false}
          width={32}
          tick={{ fill: 'var(--color-muted-foreground)', fontSize: 11 }}
          tickFormatter={(v: number) => `${v}%`}
        />
        <ChartTooltip
          content={
            <ChartTooltipContent
              renderRows={(items, label) => {
                const row = items[0]
                const d = row.payload as Row
                return (
                  <>
                    <ChartTooltipLabel>{label}</ChartTooltipLabel>
                    <ChartTooltipRow
                      color={row.color ?? 'var(--chart-1)'}
                      label="% câu đúng"
                      value={`${d.percent}%`}
                    />
                    <p className="text-muted-foreground mt-1 text-xs">
                      {d.rawCorrect}/{d.rawTotal} câu đúng
                    </p>
                  </>
                )
              }}
            />
          }
        />
        <Line
          type="monotone"
          dataKey="percent"
          stroke="var(--color-percent)"
          strokeWidth={2}
          dot={{ r: 4, fill: 'var(--color-percent)', strokeWidth: 2, stroke: 'var(--color-card)' }}
          activeDot={{ r: 5 }}
        />
      </LineChart>
    </ChartContainer>
  )
}

export default PracticeScoreTrendChart
