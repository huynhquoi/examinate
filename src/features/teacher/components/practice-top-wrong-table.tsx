/**
 * Top câu sai nhiều nhất XUYÊN mọi đề của GV — trang `/teacher/practice`. Phase 03.
 *
 * Component RIÊNG với `PracticeWeakQuestionsTable`, không cố nhồi thêm cột: bảng này
 * có cột "Đề" (gộp `exam_id, question_no, part` — CLAUDE.md §3, `question_no` cố định
 * theo cấu trúc TOEIC nên câu 101 đề A khác câu 101 đề B), bảng kia không cần cột đó
 * vì đã ở ngữ cảnh một đề.
 */
import { Card, CardContent } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import type { PracticeTopWrongRow } from '../use-practice-dashboard'

export function PracticeTopWrongTable({ rows }: { rows: PracticeTopWrongRow[] }) {
  if (rows.length === 0) {
    return (
      <Card className="py-4">
        <CardContent className="text-muted-foreground px-4 text-sm">
          Chưa có câu nào bị sai trong lượt luyện tập nào.
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="border-border overflow-hidden rounded-xl border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Đề</TableHead>
            <TableHead>Câu</TableHead>
            <TableHead>Part</TableHead>
            <TableHead className="text-right">Đã làm</TableHead>
            <TableHead className="text-right">Sai</TableHead>
            <TableHead>Tỉ lệ</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => {
            const percent =
              r.times_answered > 0 ? Math.round((r.times_wrong / r.times_answered) * 100) : 0
            return (
              <TableRow key={`${r.exam_id}-${r.part}-${r.question_no}`}>
                <TableCell className="whitespace-normal">{r.exam_title}</TableCell>
                <TableCell className="font-medium tabular-nums">{r.question_no}</TableCell>
                <TableCell className="text-muted-foreground">{r.part}</TableCell>
                <TableCell className="text-right tabular-nums">{r.times_answered}</TableCell>
                <TableCell className="text-right tabular-nums">{r.times_wrong}</TableCell>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <div className="bg-muted h-1.5 w-24 overflow-hidden rounded-full">
                      <div
                        className={cn(
                          'h-full rounded-full',
                          percent >= 70 ? 'bg-destructive' : 'bg-primary',
                        )}
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                    <span className="text-muted-foreground text-xs tabular-nums">{percent}%</span>
                  </div>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}
