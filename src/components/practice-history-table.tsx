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
 *
 * `onSelect` optional (phase 04, `/history`): có mới gắn `role="button"` + bàn phím
 * (Enter/Space) + `cursor-pointer`. Không truyền → `student-practice.tsx` (trang GV,
 * phase 03) không đổi hành vi. Dòng `isDraft` (bỏ dở) KHÔNG BAO GIỜ gắn handler —
 * chưa nộp thì không có gì để xem lại.
 */
import type { KeyboardEvent } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import type { PracticeAttemptRow } from '@/features/practice/practice-history-types'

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

type Props = {
  attempts: PracticeAttemptRow[]
  onSelect?: (attemptId: string) => void
}

export function PracticeHistoryTable({ attempts, onSelect }: Props) {
  if (attempts.length === 0) {
    return (
      <Card className="py-4">
        <CardContent className="text-muted-foreground px-4 text-center text-sm">
          Không có lượt nào khớp bộ lọc.
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="border-border overflow-hidden rounded-xl border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Ngày</TableHead>
            <TableHead>Đề</TableHead>
            <TableHead>Phạm vi</TableHead>
            <TableHead className="text-right">Đúng/Tổng</TableHead>
            <TableHead className="text-right">Điểm</TableHead>
            <TableHead className="text-right">Thời gian làm</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {attempts.map((a) => {
            const isDraft = a.submitted_at === null
            const selectable = !isDraft && onSelect !== undefined

            const handleKeyDown = (e: KeyboardEvent<HTMLTableRowElement>) => {
              if (e.key !== 'Enter' && e.key !== ' ') return
              e.preventDefault()
              onSelect?.(a.attempt_id)
            }

            return (
              <TableRow
                key={a.attempt_id}
                className={cn(isDraft && 'opacity-50', selectable && 'cursor-pointer hover:bg-accent')}
                role={selectable ? 'button' : undefined}
                tabIndex={selectable ? 0 : undefined}
                onClick={selectable ? () => onSelect?.(a.attempt_id) : undefined}
                onKeyDown={selectable ? handleKeyDown : undefined}
              >
                <TableCell>
                  {fmtDateTime(a.started_at)}
                  {isDraft && <span className="text-muted-foreground ml-1.5 text-[11px]">bỏ dở</span>}
                </TableCell>
                <TableCell className="whitespace-normal">{a.exam_title}</TableCell>
                <TableCell className="text-muted-foreground">{scopeLabel(a.scope, a.parts)}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {a.raw_correct !== null && a.raw_total !== null
                    ? `${a.raw_correct}/${a.raw_total}`
                    : '—'}
                </TableCell>
                <TableCell className="text-right tabular-nums">{a.total_score ?? '—'}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {!isDraft && a.submitted_at ? fmtDuration(a.started_at, a.submitted_at) : '—'}
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}
