/**
 * Bảng mọi đề của GV kèm thống kê luyện tập — trang `/teacher/practice`. Phase 03.
 *
 * Đề chưa ai luyện vẫn hiện (RPC `practice_dashboard_overview` LEFT JOIN), số 0 —
 * thông tin thật, không phải rác. `avg_total_score` NULL hiện "—", KHÔNG hiện 0 (0
 * trông như một điểm số thật).
 */
import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { PracticeOverviewRow } from '../use-practice-dashboard'

export function PracticeOverviewTable({ rows }: { rows: PracticeOverviewRow[] }) {
  if (rows.length === 0) {
    return (
      <Card className="py-4">
        <CardContent className="text-muted-foreground px-4 text-sm">Chưa có đề nào.</CardContent>
      </Card>
    )
  }

  return (
    <div className="border-border overflow-hidden rounded-xl border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Đề</TableHead>
            <TableHead>Luyện tập</TableHead>
            <TableHead className="text-right">Lượt</TableHead>
            <TableHead className="text-right">Đã nộp</TableHead>
            <TableHead className="text-right">Số HS</TableHead>
            <TableHead className="text-right">Điểm TB</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.exam_id}>
              <TableCell className="whitespace-normal font-medium">
                <Link
                  to={`/teacher/exams/${r.exam_id}/results`}
                  className="hover:underline"
                >
                  {r.exam_title}
                </Link>
              </TableCell>
              <TableCell>
                {r.practice_enabled ? (
                  <Badge variant="reading">Đang mở</Badge>
                ) : (
                  <Badge variant="muted">Đã tắt</Badge>
                )}
              </TableCell>
              <TableCell className="text-right tabular-nums">{r.total_attempts}</TableCell>
              <TableCell className="text-right tabular-nums">{r.submitted_attempts}</TableCell>
              <TableCell className="text-right tabular-nums">{r.distinct_students}</TableCell>
              <TableCell className="text-right tabular-nums">
                {r.avg_total_score === null ? '—' : Math.round(r.avg_total_score)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
