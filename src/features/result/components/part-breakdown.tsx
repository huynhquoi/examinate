/**
 * Số câu đúng từng part.
 *
 * Đây là thứ có ích hơn điểm tổng cho việc học: "sai 12/13 câu Part 3" nói cho học
 * sinh biết ôn gì, còn "410 điểm" thì không.
 *
 * Chỉ render part CÓ TRONG ĐỀ. Đề Reading-only không được hiện Part 1–4 với 0/0 —
 * trông như làm sai hết.
 */
import { LISTENING_PARTS } from '@/lib/toeic-constants'
import type { PartBreakdown as Row } from '../result-types'

const SECTION_OF = (part: number) =>
  (LISTENING_PARTS as number[]).includes(part) ? 'Listening' : 'Reading'

function Bar({ correct, total }: { correct: number; total: number }) {
  // `total` không bao giờ là 0 ở đây (part chỉ xuất hiện khi có câu), nhưng chia cho
  // 0 là NaN và NaN trong `width` làm cả thanh biến mất — rẻ hơn là chặn trước.
  const percent = total > 0 ? Math.round((correct / total) * 100) : 0
  return (
    <div className="bg-muted h-1.5 w-full overflow-hidden rounded-full">
      <div className="bg-primary h-full rounded-full" style={{ width: `${percent}%` }} />
    </div>
  )
}

export function PartBreakdown({ rows }: { rows: Row[] }) {
  if (rows.length === 0) return null

  return (
    <section className="border-border bg-card space-y-3 rounded-xl border p-4">
      <h2 className="text-sm font-semibold">Số câu đúng theo part</h2>

      <div className="space-y-2.5">
        {rows.map((r) => (
          <div key={r.part} className="space-y-1">
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span>
                Part {r.part}
                <span className="text-muted-foreground ml-1.5 text-sm">{SECTION_OF(r.part)}</span>
              </span>
              <span className="tabular-nums">
                <strong>{r.correct}</strong>
                <span className="text-muted-foreground">/{r.total}</span>
              </span>
            </div>
            <Bar correct={r.correct} total={r.total} />
          </div>
        ))}
      </div>
    </section>
  )
}
