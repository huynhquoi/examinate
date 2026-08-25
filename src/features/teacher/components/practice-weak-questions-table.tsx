/**
 * Câu hay sai nhất của MỘT học sinh, trong MỘT đề — component MỚI, KHÔNG dùng lại
 * `question-stats-table.tsx`.
 *
 * Cùng trông như nhau, khác mẫu số: `exam_question_stats` chia cho SỐ HỌC SINH đã
 * nộp của một đề (một em một lượt); ở đây mẫu số là SỐ LƯỢT em ấy đã luyện câu đó
 * (một em nhiều lượt, mỗi câu số lượt khác nhau vì em ấy luyện part khác nhau). Dùng
 * lại component kia là một cột tên `graded_total` mang nghĩa khác — đúng loại nhầm
 * lẫn làm GV đọc sai số liệu.
 *
 * KHÔNG cột nào chứa `question_text` / `correct_answer`: RPC `practice_weak_questions`
 * không trả chúng (§8 không chi phối, cùng lý do `exam_question_stats`).
 *
 * Đã sắp theo số lần sai giảm dần TỪ RPC (`order by times_wrong desc, question_no`) —
 * không sắp lại ở đây.
 */
import { Card, CardContent } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import type { PracticeWeakQuestion } from '../use-practice-stats'

export function PracticeWeakQuestionsTable({
  stats,
  emptyMessage = 'Đề này em ấy chưa sai câu nào.',
}: {
  stats: PracticeWeakQuestion[]
  /** Câu rỗng mặc định giả định NGỮ CẢNH MỘT HS — sai khi gộp cả lớp (Phase 03). */
  emptyMessage?: string
}) {
  const missed = stats.filter((s) => s.times_wrong > 0)

  if (missed.length === 0) {
    return (
      <Card className="py-4">
        <CardContent className="text-muted-foreground px-4 text-sm">{emptyMessage}</CardContent>
      </Card>
    )
  }

  return (
    <div className="border-border overflow-hidden rounded-xl border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Câu</TableHead>
            <TableHead>Part</TableHead>
            <TableHead className="text-right">Đã làm</TableHead>
            <TableHead className="text-right">Sai</TableHead>
            <TableHead>Tỉ lệ</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {missed.map((s) => {
            const percent =
              s.times_answered > 0 ? Math.round((s.times_wrong / s.times_answered) * 100) : 0
            return (
              <TableRow key={`${s.part}-${s.question_no}`}>
                <TableCell className="font-medium tabular-nums">{s.question_no}</TableCell>
                <TableCell className="text-muted-foreground">{s.part}</TableCell>
                <TableCell className="text-right tabular-nums">{s.times_answered}</TableCell>
                <TableCell className="text-right tabular-nums">{s.times_wrong}</TableCell>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <div className="bg-muted h-1.5 w-24 overflow-hidden rounded-full">
                      <div
                        className={cn('h-full rounded-full', percent >= 70 ? 'bg-destructive' : 'bg-primary')}
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                    <span className="text-muted-foreground text-sm tabular-nums">{percent}%</span>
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
