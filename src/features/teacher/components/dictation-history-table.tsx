/**
 * Lịch sử luyện nghe điền từ của MỘT học sinh — cho trang GV (phase 05). Cùng
 * khuôn `PracticeHistoryTable` (props `attempts`/`onSelect`) nhưng KHÔNG có khái
 * niệm "bỏ dở": `dictation_attempts` chỉ INSERT lúc nộp (CLAUDE.md §4), nên mọi
 * hàng đều bấm được.
 */
import type { KeyboardEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatCountdown } from '@/features/exam/timer-math'
import type { TeacherDictationRow } from '../use-student-activity'

function fmtDateTime(iso: string): string {
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getDate())}/${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`
}

type Props = {
  attempts: TeacherDictationRow[]
  onSelect: (attemptId: string) => void
}

export function DictationHistoryTable({ attempts, onSelect }: Props) {
  if (attempts.length === 0) {
    return (
      <Card className="py-4">
        <CardContent className="text-muted-foreground px-4 text-center text-sm">
          Em này chưa luyện nghe điền từ lần nào.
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
            <TableHead>Part</TableHead>
            <TableHead className="text-right">Đúng/Tổng ô</TableHead>
            <TableHead className="text-right">Thời gian</TableHead>
            <TableHead className="text-right">Xem chi tiết</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {attempts.map((a) => {
            const handleKeyDown = (e: KeyboardEvent<HTMLTableRowElement>) => {
              if (e.key !== 'Enter' && e.key !== ' ') return
              e.preventDefault()
              onSelect(a.attempt_id)
            }
            return (
              <TableRow
                key={a.attempt_id}
                className="cursor-pointer hover:bg-accent"
                role="button"
                tabIndex={0}
                onClick={() => onSelect(a.attempt_id)}
                onKeyDown={handleKeyDown}
              >
                <TableCell>{fmtDateTime(a.submitted_at)}</TableCell>
                <TableCell className="whitespace-normal">{a.exam_title}</TableCell>
                <TableCell className="text-muted-foreground">
                  Part {a.part} · đoạn {a.order_index + 1}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {a.correct_count}/{a.blanks_total}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatCountdown(a.duration_seconds)}
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation()
                      onSelect(a.attempt_id)
                    }}
                  >
                    Xem chi tiết
                  </Button>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}
