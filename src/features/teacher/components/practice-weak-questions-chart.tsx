/**
 * Bar chart tỷ lệ sai theo câu (top 15, giảm dần) — đặt TRÊN `PracticeWeakQuestionsTable`
 * đã có trong tab "Luyện tập" (`practice-exam-section.tsx`). BỔ SUNG, không thay bảng:
 * bảng còn nhiều dòng hơn số bar hiển thị được ở đây (phase-07.md, Requirements #1).
 *
 * Vẽ theo TỶ LỆ sai (`times_wrong/times_answered`), KHÔNG phải số đếm thô — nhất
 * quán với lý do Phase 1 chọn `avg_raw_percent` có trọng số thay vì đếm thô (Key
 * Insights phase-07.md).
 *
 * Nhãn "Q101" ngắn → cột DỌC (không cần nhãn trục ngang để tránh chồng chữ, khác
 * `PracticeTopWrongChart` — nhãn dài hơn nên nằm ngang).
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

  // < 2 cột không phải chuyện so sánh — bảng bên dưới đã đủ (dataviz skill,
  // anti-patterns.md: "a one-bar bar chart" nên là stat tile, không phải chart).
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
                // An toàn: `payload` là dòng trong `data` ở trên, do chính file này dựng.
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
                    <p className="text-muted-foreground mt-1 text-[11px]">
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
