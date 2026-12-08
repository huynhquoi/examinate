import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  ChartTooltipLabel,
  ChartTooltipRow,
  type ChartConfig,
} from '@/components/ui/chart'
import type { PracticeWeakQuestion } from '../use-practice-stats'

const TOP_N = 15

const chartConfig: ChartConfig = {
  wrongRate: { label: 'Tỉ lệ sai', color: 'var(--chart-1)' },
}

type Row = {
  key: string
  label: string
  part: number
  timesAnswered: number
  timesWrong: number
  wrongRate: number
}

export function PracticeWeakQuestionsChart({ stats }: { stats: PracticeWeakQuestion[] }) {
  const data: Row[] = stats
    .filter((s) => s.times_wrong > 0)
    .map((s) => ({
      key: `${s.part}-${s.question_no}`,
      label: `Q${s.question_no}`,
      part: s.part,
      timesAnswered: s.times_answered,
      timesWrong: s.times_wrong,
      wrongRate: s.times_answered > 0 ? Math.round((s.times_wrong / s.times_answered) * 100) : 0,
    }))
    .sort((a, b) => b.wrongRate - a.wrongRate)
    .slice(0, TOP_N)

  if (data.length < 2) return null

  return (
    <ChartContainer config={chartConfig} className="h-72 w-full">
      <BarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--color-border)" strokeDasharray="0" />
        <XAxis
          dataKey="label"
          tickLine={false}
          axisLine={{ stroke: 'var(--color-border)' }}
          tick={{ fill: 'var(--color-muted-foreground)', fontSize: 11 }}
        />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={32}
          domain={[0, 100]}
          tick={{ fill: 'var(--color-muted-foreground)', fontSize: 11 }}
          tickFormatter={(v: number) => `${v}%`}
        />
        <ChartTooltip
          cursor={{ fill: 'var(--color-muted)' }}
          content={
            <ChartTooltipContent
              renderRows={(items, label) => {
                const row = items[0]
                const d = row.payload as Row
                return (
                  <>
                    <ChartTooltipLabel>
                      {label} · Part {d.part}
                    </ChartTooltipLabel>
                    <ChartTooltipRow
                      color={row.color ?? 'var(--chart-1)'}
                      label="Tỉ lệ sai"
                      value={`${d.wrongRate}%`}
                    />
                    <p className="text-muted-foreground mt-1 text-xs">
                      {d.timesWrong}/{d.timesAnswered} lượt trả lời
                    </p>
                  </>
                )
              }}
            />
          }
        />
        <Bar dataKey="wrongRate" fill="var(--color-wrongRate)" radius={[4, 4, 0, 0]} maxBarSize={24} />
      </BarChart>
    </ChartContainer>
  )
}
