import { PercentBar } from './percent-bar'
import { toPercent } from './stats-schema'
import type { QuestionChoices } from './use-practice-stats-filtered'

type Props = { data: QuestionChoices; perStudent?: boolean }

export function ChoiceBars({ data, perStudent = false }: Props) {
  const unit = perStudent ? 'học viên' : 'lượt'
  const total = data.answered + data.skipped
  const bars = [
    { label: 'A', count: data.chose_a },
    { label: 'B', count: data.chose_b },
    { label: 'C', count: data.chose_c },
    // Part 2 has three options, so the server sends null for D.
    ...(data.chose_d === null ? [] : [{ label: 'D', count: data.chose_d }]),
    { label: 'Bỏ qua', count: data.skipped },
  ]
  return (
    <>
      <dl className="space-y-2">
        {bars.map((bar) => (
          <div key={bar.label} className="grid grid-cols-[4rem_1fr_auto] items-center gap-3">
            <dt className="text-sm font-medium">{bar.label}</dt>
            <dd>
              <PercentBar percent={toPercent(bar.count, total)} />
            </dd>
            <dd className="text-muted-foreground text-sm tabular-nums">{bar.count} {unit}</dd>
          </div>
        ))}
      </dl>
      <p className="text-muted-foreground mt-4 text-sm">
        {data.correct} trong {total} {unit} chọn đúng.
      </p>
    </>
  )
}
