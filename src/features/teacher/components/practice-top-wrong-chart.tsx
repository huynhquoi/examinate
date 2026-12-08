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
const EXAM_LABEL_MAX = 16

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
      label: `Câu ${r.question_no} · ${truncate(r.exam_title, EXAM_LABEL_MAX)}`,
      timesAnswered: r.times_answered,
      timesWrong: r.times_wrong,
      wrongRate: r.times_answered > 0 ? Math.round((r.times_wrong / r.times_answered) * 100) : 0,
    }))
    .sort((a, b) => b.wrongRate - a.wrongRate)

  if (data.length < 2) return null
  const labelByKey = new Map(data.map((d) => [d.key, d.label]))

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
          tick={{ fill: 'var(--color-muted-foreground)', fontSize: 12 }}
        />
        <YAxis
          type="category"
          dataKey="key"
          tickFormatter={(key: string) => labelByKey.get(key) ?? ''}
          tickLine={false}
          axisLine={false}
          width={170}
          tick={{ fill: 'var(--color-muted-foreground)', fontSize: 12 }}
        />
        <ChartTooltip
          cursor={{ fill: 'var(--color-muted)' }}
          content={
            <ChartTooltipContent
              renderRows={(items) => {
                const row = items[0]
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
                    <p className="text-muted-foreground mt-1 text-xs">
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
