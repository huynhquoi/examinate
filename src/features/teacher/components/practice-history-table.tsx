/**
 * Lịch sử luyện tập của MỘT học sinh — mọi lượt, mới nhất trên đầu.
 *
 * Lượt CHƯA NỘP (bỏ dở) vẫn hiện, chỉ mờ đi + nhãn "bỏ dở" — đó là thông tin thật (em
 * ấy đã mở luyện rồi bỏ), không phải rác nên không ẩn.
 *
 * "Thời gian làm" chỉ tính được cho lượt ĐÃ NỘP (`submitted_at - started_at`). Lượt bỏ
 * dở hiện "—", KHÔNG hiện khoảng cách tới `now()` — con số đó chỉ nói em ấy bỏ dở bao
 * lâu rồi, không nói em ấy đã LÀM bao lâu.
 *
 * `total_score` NULL khi `scope='part'` (CHECK ở phase 01: một part lẻ không có điểm
 * quy đổi) — hiện "—", KHÔNG hiện 0 (0 trông như một điểm số thật).
 */
import { cn } from '@/lib/utils'
import type { PracticeAttemptRow } from '../use-practice-stats'

function fmtDateTime(iso: string): string {
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getDate())}/${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`
}

function fmtDuration(startIso: string, endIso: string): string {
  const ms = new Date(endIso).getTime() - new Date(startIso).getTime()
  const totalMinutes = Math.max(0, Math.round(ms / 60_000))
  const h = Math.floor(totalMinutes / 60)
  const m = totalMinutes % 60
  return h > 0 ? `${h}g ${m}p` : `${m} phút`
}

const scopeLabel = (scope: string, parts: number[] | null) =>
  scope === 'full' ? 'Full test' : `Part ${(parts ?? []).join(', ')}`

export function PracticeHistoryTable({ attempts }: { attempts: PracticeAttemptRow[] }) {
  if (attempts.length === 0) {
    return (
      <p className="border-border bg-card text-muted-foreground rounded-xl border p-6 text-center text-sm">
        Không có lượt nào khớp bộ lọc.
      </p>
    )
  }

  return (
    <div className="border-border overflow-x-auto rounded-xl border">
      <table className="w-full text-sm">
        <thead className="bg-muted/50 text-muted-foreground">
          <tr>
            <th className="p-2 text-left font-medium">Ngày</th>
            <th className="p-2 text-left font-medium">Đề</th>
            <th className="p-2 text-left font-medium">Phạm vi</th>
            <th className="p-2 text-right font-medium">Đúng/Tổng</th>
            <th className="p-2 text-right font-medium">Điểm</th>
            <th className="p-2 text-right font-medium">Thời gian làm</th>
          </tr>
        </thead>
        <tbody>
          {attempts.map((a) => {
            const isDraft = a.submitted_at === null
            return (
              <tr key={a.attempt_id} className={cn('border-border border-t', isDraft && 'opacity-50')}>
                <td className="p-2 whitespace-nowrap">
                  {fmtDateTime(a.started_at)}
                  {isDraft && <span className="text-muted-foreground ml-1.5 text-[11px]">bỏ dở</span>}
                </td>
                <td className="p-2">{a.exam_title}</td>
                <td className="text-muted-foreground p-2">{scopeLabel(a.scope, a.parts)}</td>
                <td className="p-2 text-right tabular-nums">
                  {a.raw_correct !== null && a.raw_total !== null
                    ? `${a.raw_correct}/${a.raw_total}`
                    : '—'}
                </td>
                <td className="p-2 text-right tabular-nums">{a.total_score ?? '—'}</td>
                <td className="p-2 text-right tabular-nums">
                  {!isDraft && a.submitted_at ? fmtDuration(a.started_at, a.submitted_at) : '—'}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
