/**
 * Bar chart top câu sai toàn hệ thống (XUYÊN mọi đề) — đặt TRÊN `PracticeTopWrongTable`
 * ở trang `/teacher/practice`.
 *
 * Vẽ theo TỶ LỆ sai (không phải số đếm thô) — cùng lý do `PracticeWeakQuestionsChart`
 * (Key Insights phase-07.md). Nhãn kèm tên đề rút gọn (vd "Đề A · Q101") vì cùng
 * `question_no` có thể thuộc nhiều đề khác nhau (CLAUDE.md §3, comment M2 phase 01).
 * Nhãn kết hợp dài → cột NGANG.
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
import type { PracticeTopWrongRow } from '../use-practice-dashboard'

const ROW_HEIGHT_PX = 36
const MIN_HEIGHT_PX = 160
const EXAM_LABEL_MAX = 14

const chartConfig: ChartConfig = {
  wrongRate: { label: 'Tỉ lệ sai', color: 'var(--chart-1)' },
}

const truncate = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s)

type Row = {
  key: string
  examTitle: string
  questionNo: number
  part: number
  label: string
  timesAnswered: number
  timesWrong: number
  wrongRate: number
}

export function PracticeTopWrongChart({ rows }: { rows: PracticeTopWrongRow[] }) {
  const data: Row[] = rows
    .map((r) => ({
      key: `${r.exam_id}-${r.part}-${r.question_no}`,
      examTitle: r.exam_title,
      questionNo: r.question_no,
      part: r.part,
      label: `${truncate(r.exam_title, EXAM_LABEL_MAX)} · Q${r.question_no}`,
      timesAnswered: r.times_answered,
      timesWrong: r.times_wrong,
      wrongRate: r.times_answered > 0 ? Math.round((r.times_wrong / r.times_answered) * 100) : 0,
    }))
    .sort((a, b) => b.wrongRate - a.wrongRate)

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
          domain={[0, 100]}
          tickFormatter={(v: number) => `${v}%`}
          tickLine={false}
          axisLine={{ stroke: 'var(--color-border)' }}
          tick={{ fill: 'var(--color-muted-foreground)', fontSize: 11 }}
        />
        <YAxis
          type="category"
          dataKey="label"
          tickLine={false}
          axisLine={false}
          width={140}
          tick={{ fill: 'var(--color-muted-foreground)', fontSize: 11 }}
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
                    <ChartTooltipLabel>
                      {d.examTitle} · Câu {d.questionNo} (Part {d.part})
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
        <Bar dataKey="wrongRate" fill="var(--color-wrongRate)" radius={[0, 4, 4, 0]} maxBarSize={24} />
      </BarChart>
    </ChartContainer>
  )
}
