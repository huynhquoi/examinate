import { Bar, BarChart, BarStack, CartesianGrid, XAxis, YAxis } from 'recharts'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  ChartTooltipLabel,
  ChartTooltipRow,
  type ChartConfig,
} from '@/components/ui/chart'
import { ACTIVITIES, dayLabel } from './activity-series'
import type { ActivityDay } from './use-learning-activity'

const ACTIVITY_CONFIG: ChartConfig = Object.fromEntries(
  ACTIVITIES.map(({ key, label }) => [key, { label, color: `var(--activity-${key})` }]),
)

const TICK = { fill: 'var(--color-muted-foreground)', fontSize: 11 }

// A week compares activities side by side; a month only has room for a stack.
export function OverviewActivityChart({ days }: { days: ActivityDay[] }) {
  const stacked = days.length > 7
  const bars = ACTIVITIES.map(({ key }) => (
    <Bar
      key={key}
      dataKey={key}
      fill={`var(--color-${key})`}
      radius={stacked ? 0 : [4, 4, 0, 0]}
      stroke={stacked ? 'var(--color-card)' : undefined}
      strokeWidth={stacked ? 1 : 0}
      maxBarSize={stacked ? 20 : 14}
      isAnimationActive={false}
    />
  ))
  return (
    <ChartContainer config={ACTIVITY_CONFIG} style={{ height: 260 }} aria-hidden>
      <BarChart data={days} accessibilityLayer={false} barGap={2} margin={{ top: 8, right: 0, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--color-border)" />
        <XAxis dataKey="day" tickFormatter={dayLabel} tickLine={false} axisLine={false} tick={TICK} minTickGap={12} />
        <YAxis allowDecimals={false} width={32} tickLine={false} axisLine={false} tick={TICK} />
        <ChartTooltip
          cursor={{ fill: 'var(--color-muted)' }}
          content={
            <ChartTooltipContent
              renderRows={(items) => {
                const day = items[0].payload as ActivityDay
                return (
                  <>
                    <ChartTooltipLabel>{dayLabel(day.day)}</ChartTooltipLabel>
                    {ACTIVITIES.map(({ key, label }) => (
                      <ChartTooltipRow key={key} color={`var(--activity-${key})`} label={label} value={day[key]} />
                    ))}
                  </>
                )
              }}
            />
          }
        />
        {stacked ? <BarStack radius={[4, 4, 0, 0]}>{bars}</BarStack> : bars}
      </BarChart>
    </ChartContainer>
  )
}
