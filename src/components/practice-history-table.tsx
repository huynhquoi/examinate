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
