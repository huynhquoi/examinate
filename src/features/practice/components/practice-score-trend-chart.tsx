/**
 * Line chart % câu đúng qua các lượt ĐÃ NỘP của đúng đề đang xem — đặt TRÊN bảng
 * lịch sử trong tab "Lịch sử" (`exam-practice-history.tsx`).
 *
 * Dùng `raw_correct/raw_total` (%), TUYỆT ĐỐI KHÔNG `total_score` — `total_score`
 * là NULL với `scope='part'` (CHECK ở `practice_attempts`), một em luyện xen kẽ
 * full-test và theo-part sẽ có điểm NULL nếu chart dùng `total_score` (Key Insights
 * phase-07.md, CLAUDE.md §4).
 *
 * KHÔNG tự ẩn khi < 2 điểm dữ liệu — component cha (`ExamPracticeHistory`) quyết
 * định có render component này hay không qua điều kiện `length` (phase-07.md,
 * Implementation Steps #8: "component cha quyết định, không phải chart tự ẩn bên
 * trong").
 *
 * Import CHỈ `chart.tsx` (trung lập) + type thuần — KHÔNG import gì từ
 * `src/features/teacher/` hay `@tanstack/react-query` (`scripts/verify-student-bundle.ts`,
 * CLAUDE.md §7).
 */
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
                // An toàn: `payload` là dòng trong `data` ở trên, do chính file này dựng.
                const d = row.payload as Row
                return (
                  <>
                    <ChartTooltipLabel>{label}</ChartTooltipLabel>
                    <ChartTooltipRow
                      color={row.color ?? 'var(--chart-1)'}
                      label="% câu đúng"
                      value={`${d.percent}%`}
                    />
                    <p className="text-muted-foreground mt-1 text-[11px]">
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

/**
 * `React.lazy()` chỉ nhận default export. Giữ nguyên named export ở trên (phase-07.md)
 * để không vỡ nơi import bằng tên nếu có — dòng dưới đây CHỈ phục vụ `lazy()` ở
 * `exam-practice-history.tsx` (phase-08.md).
 */
export default PracticeScoreTrendChart
