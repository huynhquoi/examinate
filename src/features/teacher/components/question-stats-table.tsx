/**
 * Câu nào cả lớp sai nhiều nhất.
 *
 * Đây là thứ có giá trị dạy học thật: nó nói cho GV biết dạy lại phần nào. Sắp xếp
 * theo số sai giảm dần (RPC `exam_question_stats` đã sort) và chỉ hiện top N — 200
 * dòng thì không ai đọc.
 *
 * KHÔNG hiện nội dung câu hỏi hay đáp án: RPC không trả về chúng. Số câu sai không
 * nói ra đáp án là gì, nên bảng này không bị §8 chi phối — xem được ngay, không phải
 * chờ mở review.
 */
import { useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import type { QuestionStat } from '../use-results'

const TOP_N = 20

export function QuestionStatsTable({ stats }: { stats: QuestionStat[] }) {
  const [showAll, setShowAll] = useState(false)

  if (stats.length === 0) return null

  const graded = stats[0].graded_total
  // Chỉ liệt kê câu CÓ người sai. Câu cả lớp làm đúng không cần dạy lại.
  const missed = stats.filter((s) => s.wrong > 0)

  if (missed.length === 0) {
    return (
      <Card className="py-4">
        <CardContent className="space-y-1 px-4">
          <h2 className="text-sm font-semibold">Câu sai nhiều nhất</h2>
          <p className="text-muted-foreground text-xs">
            Cả lớp làm đúng hết. Không có gì để dạy lại.
          </p>
        </CardContent>
      </Card>
    )
  }

  const shown = showAll ? missed : missed.slice(0, TOP_N)

  return (
    <Card className="py-4">
      <CardContent className="space-y-3 px-4">
        <div>
          <h2 className="text-sm font-semibold">Câu sai nhiều nhất</h2>
          <p className="text-muted-foreground mt-0.5 text-xs">
            Trên {graded} bài đã nộp. "Sai" gồm cả bỏ trống và gửi muộn bị loại.
          </p>
        </div>

        <div className="border-border overflow-hidden rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Câu</TableHead>
                <TableHead>Part</TableHead>
                <TableHead className="text-right">Sai</TableHead>
                <TableHead>Tỉ lệ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((s) => {
                const percent = graded > 0 ? Math.round((s.wrong / graded) * 100) : 0
                return (
                  <TableRow key={s.question_no}>
                    <TableCell className="font-medium tabular-nums">{s.question_no}</TableCell>
                    <TableCell className="text-muted-foreground">{s.part}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {s.wrong}/{graded}
                    </TableCell>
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

        {missed.length > TOP_N && (
          <button
            type="button"
            onClick={() => setShowAll(!showAll)}
            className="text-muted-foreground hover:text-foreground text-xs underline"
          >
            {showAll ? `Chỉ hiện ${TOP_N} câu đầu` : `Hiện đủ ${missed.length} câu có người sai`}
          </button>
        )}
      </CardContent>
    </Card>
  )
}
