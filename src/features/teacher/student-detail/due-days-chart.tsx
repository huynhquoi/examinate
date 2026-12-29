import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  ChartTooltipLabel,
  ChartTooltipRow,
  type ChartConfig,
} from '@/components/ui/chart'
import { dayLabel } from '../overview/activity-series'
import type { StudentVocab } from './use-student-detail'

const chartConfig: ChartConfig = { count: { label: 'Từ đến hạn', color: 'var(--primary-ink)' } }
const TICK = { fill: 'var(--color-muted-foreground)', fontSize: 11 }
const TODAY = 'Hôm nay'

export default function DueDaysChart({ days }: { days: StudentVocab['due_days'] }) {
  const data = days.map(({ day, count }, i) => ({ label: i === 0 ? TODAY : dayLabel(day), count }))
  return (
    <ChartContainer config={chartConfig} className="h-56 w-full" aria-hidden>
      <BarChart data={data} accessibilityLayer={false} margin={{ top: 8, right: 0, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--color-border)" strokeDasharray="0" />
        <XAxis
          dataKey="label"
          interval={0}
          tickFormatter={(label: string) => (label === TODAY ? 'Nay' : label)}
          tickLine={false}
          axisLine={{ stroke: 'var(--color-border)' }}
          tick={TICK}
        />
        <YAxis allowDecimals={false} width={32} tickLine={false} axisLine={false} tick={TICK} />
        <ChartTooltip
          cursor={{ fill: 'var(--color-muted)' }}
          content={
            <ChartTooltipContent
              renderRows={(items, label) => (
                <>
                  <ChartTooltipLabel>{label}</ChartTooltipLabel>
                  <ChartTooltipRow color="var(--primary-ink)" label="Từ đến hạn" value={String(items[0].value)} />
                </>
              )}
            />
          }
        />
        <Bar dataKey="count" fill="var(--color-count)" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
      </BarChart>
    </ChartContainer>
  )
}
