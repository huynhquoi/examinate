import { Bar, BarChart, CartesianGrid, ReferenceLine, XAxis, YAxis } from 'recharts'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  ChartTooltipLabel,
  ChartTooltipRow,
  type ChartConfig,
} from '@/components/ui/chart'
import { formatVnd } from './format-vnd'
import { monthLabel } from './tuition-months'
import type { TuitionMonth } from './use-tuition-overview'

const CONFIG: ChartConfig = { net: { label: 'Thực thu', color: 'var(--color-primary)' } }
const TICK = { fill: 'var(--color-muted-foreground)', fontSize: 11 }
const COMPACT = new Intl.NumberFormat('vi-VN', { notation: 'compact', maximumFractionDigits: 1 })

// sr-only sits on a wrapper: a table ignores the 1px width and would widen the page.
export function TuitionMonthlyChart({ months }: { months: TuitionMonth[] }) {
  if (months.every((m) => m.paid === 0 && m.refunded === 0)) {
    return <p className="text-muted-foreground text-sm">Chưa ghi khoản nào trong {months.length} tháng qua.</p>
  }
  return (
    <>
      <ChartContainer config={CONFIG} style={{ height: 260 }} aria-hidden>
        <BarChart data={months} accessibilityLayer={false} margin={{ top: 8, right: 0, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--color-border)" />
          <XAxis dataKey="month" tickFormatter={monthLabel} tickLine={false} axisLine={false} tick={TICK} minTickGap={12} />
          <YAxis tickFormatter={(v: number) => COMPACT.format(v)} width={56} tickLine={false} axisLine={false} tick={TICK} />
          <ReferenceLine y={0} stroke="var(--color-muted-foreground)" />
          <ChartTooltip
            cursor={{ fill: 'var(--color-muted)' }}
            content={
              <ChartTooltipContent
                renderRows={(items) => {
                  const m = items[0].payload as TuitionMonth
                  return (
                    <>
                      <ChartTooltipLabel>Tháng {monthLabel(m.month)}</ChartTooltipLabel>
                      <ChartTooltipRow color="var(--color-net)" label="Thực thu" value={formatVnd(m.net)} />
                      <ChartTooltipRow color="transparent" label="Đóng" value={formatVnd(m.paid)} />
                      <ChartTooltipRow color="transparent" label="Hoàn" value={formatVnd(m.refunded)} />
                    </>
                  )
                }}
              />
            }
          />
          <Bar dataKey="net" fill="var(--color-net)" radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false} />
        </BarChart>
      </ChartContainer>
      <div className="sr-only">
        <table>
          <caption>Học phí thực thu từng tháng</caption>
          <thead>
            <tr>
              <th scope="col">Tháng</th>
              <th scope="col">Thực thu</th>
              <th scope="col">Đóng</th>
              <th scope="col">Hoàn</th>
            </tr>
          </thead>
          <tbody>
            {months.map((m) => (
              <tr key={m.month}>
                <th scope="row">{monthLabel(m.month)}</th>
                <td>{formatVnd(m.net)}</td>
                <td>{formatVnd(m.paid)}</td>
                <td>{formatVnd(m.refunded)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
