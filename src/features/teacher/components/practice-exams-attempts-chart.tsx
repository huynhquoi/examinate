/**
 * Bar chart số lượt luyện tập/đề — đặt TRÊN `PracticeOverviewTable` ở trang
 * `/teacher/practice`.
 *
 * CHỈ vẽ số lượt (KHÔNG dual-axis với điểm TB — hai đại lượng khác thang, dataviz
 * skill cấm dual-axis dứt khoát; điểm TB giữ dạng cột số trong bảng đã có, Key
 * Insights phase-07.md).
 *
 * Tên đề có thể dài → cột NGANG (nhãn trục Y, không chồng chữ như cột dọc rotate).
 */
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  ChartTooltipLabel,
  ChartTooltipRow,
  type ChartConfig,
} from '@/components/ui/chart'
import type { PracticeOverviewRow } from '../use-practice-dashboard'

const ROW_HEIGHT_PX = 36
const MIN_HEIGHT_PX = 160
const LABEL_MAX = 22

const chartConfig: ChartConfig = {
  attempts: { label: 'Lượt luyện tập', color: 'var(--chart-1)' },
}

const truncate = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s)

type Row = { key: string; title: string; attempts: number }

export function PracticeExamsAttemptsChart({ rows }: { rows: PracticeOverviewRow[] }) {
  const data: Row[] = [...rows]
    .filter((r) => r.total_attempts > 0)
    .sort((a, b) => b.total_attempts - a.total_attempts)
    .map((r) => ({ key: r.exam_id, title: r.exam_title, attempts: r.total_attempts }))

  // < 2 đề có lượt luyện thì không phải chuyện so sánh — bảng bên dưới đã đủ.
  if (data.length < 2) return null

  return (
    <ChartContainer
      config={chartConfig}
      className="w-full"
      style={{ height: Math.max(MIN_HEIGHT_PX, data.length * ROW_HEIGHT_PX) }}
    >
      <BarChart data={data} layout="vertical" margin={{ top: 8, right: 24, left: 8, bottom: 0 }}>
        <CartesianGrid horizontal={false} stroke="var(--color-border)" strokeDasharray="0" />
        <XAxis
          type="number"
          allowDecimals={false}
          tickLine={false}
          axisLine={{ stroke: 'var(--color-border)' }}
          tick={{ fill: 'var(--color-muted-foreground)', fontSize: 11 }}
        />
        <YAxis
          type="category"
          dataKey="title"
          tickLine={false}
          axisLine={false}
          width={130}
          tick={{ fill: 'var(--color-muted-foreground)', fontSize: 11 }}
          tickFormatter={(v: string) => truncate(v, LABEL_MAX)}
        />
        <ChartTooltip
          cursor={{ fill: 'var(--color-muted)' }}
          content={
            <ChartTooltipContent
              renderRows={(items) => {
                const row = items[0]
                // An toàn: `payload` là dòng trong `data` ở trên, do chính file này dựng.
                const d = row.payload as Row
                return (
                  <>
                    <ChartTooltipLabel>{d.title}</ChartTooltipLabel>
                    <ChartTooltipRow
                      color={row.color ?? 'var(--chart-1)'}
                      label="Lượt luyện tập"
                      value={d.attempts}
                    />
                  </>
                )
              }}
            />
          }
        />
        <Bar dataKey="attempts" fill="var(--color-attempts)" radius={[0, 4, 4, 0]} maxBarSize={24} />
      </BarChart>
    </ChartContainer>
  )
}
