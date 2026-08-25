/**
 * Bảng điểm cả lớp, sắp xếp được.
 *
 * Hiện CẢ em chưa nộp: một bảng chỉ có người đã nộp làm GV không thấy ai còn thiếu,
 * mà đó đúng là câu hỏi cần trả lời trước khi bấm mở xem lại (§8).
 */
import { useMemo, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import type { AttemptRow } from '../use-attempts'

type SortKey = 'name' | 'total' | 'listening' | 'reading' | 'submitted'

const COLUMNS: { key: SortKey; label: string; numeric: boolean }[] = [
  { key: 'name', label: 'Học sinh', numeric: false },
  { key: 'listening', label: 'Listening', numeric: true },
  { key: 'reading', label: 'Reading', numeric: true },
  { key: 'total', label: 'Tổng', numeric: true },
  { key: 'submitted', label: 'Nộp lúc', numeric: false },
]

/**
 * `null` luôn xếp CUỐI, bất kể chiều sắp xếp.
 *
 * Bài chưa nộp không có điểm. Coi `null` là 0 thì sắp tăng dần sẽ đẩy các em chưa
 * nộp lên đầu và trông như cả lớp bị 0 điểm.
 */
const compareNullable = (a: number | null, b: number | null, asc: boolean): number => {
  if (a === null && b === null) return 0
  if (a === null) return 1
  if (b === null) return -1
  return asc ? a - b : b - a
}

const time = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
    : '—'

export function ScoreTable({ rows }: { rows: AttemptRow[] }) {
  const [sort, setSort] = useState<{ key: SortKey; asc: boolean }>({ key: 'total', asc: false })

  const sorted = useMemo(() => {
    const copy = [...rows]
    copy.sort((x, y) => {
      switch (sort.key) {
        case 'name': {
          const r = (x.student?.full_name ?? '').localeCompare(y.student?.full_name ?? '', 'vi')
          return sort.asc ? r : -r
        }
        case 'listening':
          return compareNullable(x.scaled_listening, y.scaled_listening, sort.asc)
        case 'reading':
          return compareNullable(x.scaled_reading, y.scaled_reading, sort.asc)
        case 'total':
          return compareNullable(x.total_score, y.total_score, sort.asc)
        case 'submitted': {
          const xs = x.submitted_at === null ? null : new Date(x.submitted_at).getTime()
          const ys = y.submitted_at === null ? null : new Date(y.submitted_at).getTime()
          return compareNullable(xs, ys, sort.asc)
        }
      }
    })
    return copy
  }, [rows, sort])

  const toggle = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, asc: !s.asc } : { key, asc: key === 'name' }))

  return (
    <div className="border-border max-h-[70vh] overflow-y-auto rounded-xl border">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            {COLUMNS.map((c) => (
              <TableHead
                key={c.key}
                className={cn('bg-muted/50 sticky top-0 z-10', c.numeric && 'text-right')}
              >
                <button
                  type="button"
                  onClick={() => toggle(c.key)}
                  className="hover:text-foreground focus-visible:ring-ring rounded focus-visible:ring-2 focus-visible:outline-none"
                  // Screen reader cần biết đang sắp theo cột nào, chiều nào.
                  aria-sort={
                    sort.key === c.key ? (sort.asc ? 'ascending' : 'descending') : 'none'
                  }
                >
                  {c.label}
                  {sort.key === c.key && <span aria-hidden>{sort.asc ? ' ↑' : ' ↓'}</span>}
                </button>
              </TableHead>
            ))}
            <TableHead className="bg-muted/50 sticky top-0 z-10">Xem lại</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sorted.map((a) => (
            <TableRow key={a.id}>
              <TableCell className="whitespace-normal">
                {a.student?.full_name ?? '—'}
                {a.student?.student_code && (
                  <span className="text-muted-foreground ml-1.5 text-sm">
                    {a.student.student_code}
                  </span>
                )}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {a.scaled_listening ?? <span className="text-muted-foreground">—</span>}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {a.scaled_reading ?? <span className="text-muted-foreground">—</span>}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {a.total_score !== null ? (
                  <strong>{a.total_score}</strong>
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </TableCell>
              <TableCell className="text-muted-foreground text-sm">{time(a.submitted_at)}</TableCell>
              <TableCell className="text-sm">
                {a.review_unlocked_at !== null ? (
                  <Badge variant="success">đã mở</Badge>
                ) : (
                  <span className="text-muted-foreground">khoá</span>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
