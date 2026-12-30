import { CartesianGrid, LabelList, Line, LineChart, ReferenceLine, XAxis, YAxis } from 'recharts'
import { formatShortDay, vnDayKey } from './report-format'
import type { ReportScore } from './report-types'

const LINE = '#c2410c'
const TARGET = '#1d4ed8'
const TICK = { fill: '#4b5563', fontSize: 11 }
// More points than this and the numbers above them would overlap.
const LABELLED_POINTS = 14

// A fixed size, no ResponsiveContainer: that one measures the screen, not the paper.
export function ReportScoreChart({ trend, target }: { trend: ReportScore[]; target: number | null }) {
  const data = trend.map((t, i) => ({ turn: i, total: t.total }))
  const dayOf = (turn: number) => formatShortDay(vnDayKey(trend[turn].submitted_at))

  return (
    <LineChart width={660} height={230} data={data} margin={{ top: 20, right: 24, left: 0, bottom: 0 }} accessibilityLayer={false}>
      <CartesianGrid vertical={false} stroke="#e5e7eb" />
      <XAxis dataKey="turn" tickFormatter={dayOf} tickLine={false} axisLine={{ stroke: '#9ca3af' }} tick={TICK} padding={{ left: 16, right: 16 }} />
      <YAxis domain={[0, 990]} ticks={[0, 250, 500, 750, 990]} tickLine={false} axisLine={false} width={40} tick={TICK} />
      {target !== null && <ReferenceLine y={target} stroke={TARGET} strokeWidth={1.5} strokeDasharray="6 4" />}
      <Line type="linear" dataKey="total" stroke={LINE} strokeWidth={2} dot={{ r: 3.5, fill: LINE, stroke: '#fff', strokeWidth: 1 }} isAnimationActive={false}>
        {trend.length <= LABELLED_POINTS && <LabelList dataKey="total" position="top" fill="#1f2937" fontSize={11} />}
      </Line>
    </LineChart>
  )
}
