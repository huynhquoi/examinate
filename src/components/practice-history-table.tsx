/**
 * Lịch sử luyện tập của MỘT học sinh — mọi lượt, mới nhất trên đầu.
 *
 * Lượt CHƯA NỘP (bỏ dở) vẫn hiện, chỉ mờ đi + nhãn "bỏ dở" — đó là thông tin thật (em
 * ấy đã mở luyện rồi bỏ), không phải rác nên không ẩn.
 *
 * Cột "Ngày" = `submitted_at ?? started_at` (phase 03, Key Insight 6): `started_at`
 * giờ BẤT BIẾN (không còn reset khi resume — CLAUDE.md §4), nên với lượt ĐÃ NỘP,
 * ngày nộp mới là thứ tự thời gian đúng nghĩa với người xem; lượt CÒN DỞ chưa có
 * `submitted_at` thì tạm dùng `started_at`.
 *
 * Cột "Thời gian làm" đọc THẲNG `duration_seconds` (HS báo, server đã kẹp —
 * CLAUDE.md §7), KHÔNG còn tự tính `submitted_at − started_at`: công thức đó SAI từ
 * khi `started_at` thành bất biến — lượt mở tuần trước, nộp hôm nay sẽ hiện "7 ngày"
 * thay vì thời gian làm bài thật. Đọc bằng `typeof === 'number'`, không phải
 * `!== null` — `practice_history(uuid)` (RPC phía GV) chưa trả cột này nên giá trị
 * có thể là `undefined` (xem `practice-history-types.ts`).
 *
 * `total_score` NULL khi `scope='part'` (CHECK ở phase 01: một part lẻ không có điểm
 * quy đổi) — hiện "—", KHÔNG hiện 0 (0 trông như một điểm số thật).
 *
 * `onSelect` optional: có mới gắn `role="button"` + bàn phím (Enter/Space) +
 * `cursor-pointer` LẪN cột "Xem chi tiết" hiện nút tường minh (phase 03,
 * Requirements — trước đây chỉ có thể click cả dòng, không có gợi ý trực quan nào).
 * `onSelect` chỉ nhận `attemptId` — nơi gọi tự quyết định NAVIGATE ĐI ĐÂU, nên HS
 * (`/history`) và GV (`student-practice-tab.tsx`, phase 05) trỏ tới hai route khác
 * nhau (`/history/:id` và `/teacher/students/:studentId/practice/:id`) mà component
 * này không cần biết gì về hai route đó. Dòng `isDraft` (bỏ dở) KHÔNG BAO GIỜ gắn
 * handler — chưa nộp thì không có gì để xem lại.
 */
import type { KeyboardEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatCountdown } from '@/features/exam/timer-math'
import { cn } from '@/lib/utils'
import type { PracticeAttemptRow } from '@/features/practice/practice-history-types'

function fmtDateTime(iso: string): string {
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getDate())}/${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`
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
            <TableHead className="text-right">Xem chi tiết</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {attempts.map((a) => {
            const isDraft = a.submitted_at === null
            const selectable = !isDraft && onSelect !== undefined
            const dateIso = a.submitted_at ?? a.started_at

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
                  {fmtDateTime(dateIso)}
                  {isDraft && <span className="text-muted-foreground ml-1.5 text-xs">bỏ dở</span>}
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
                  {typeof a.duration_seconds === 'number' ? formatCountdown(a.duration_seconds) : '—'}
                </TableCell>
                <TableCell className="text-right">
                  {selectable && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation()
                        onSelect?.(a.attempt_id)
                      }}
                    >
                      Xem chi tiết
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}
