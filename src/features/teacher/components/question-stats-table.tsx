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
      <section className="border-border bg-card rounded-xl border p-4">
        <h2 className="text-sm font-semibold">Câu sai nhiều nhất</h2>
        <p className="text-muted-foreground mt-1 text-xs">
          Cả lớp làm đúng hết. Không có gì để dạy lại.
        </p>
      </section>
    )
  }

  const shown = showAll ? missed : missed.slice(0, TOP_N)

  return (
    <section className="border-border bg-card space-y-3 rounded-xl border p-4">
      <div>
        <h2 className="text-sm font-semibold">Câu sai nhiều nhất</h2>
        <p className="text-muted-foreground mt-0.5 text-xs">
          Trên {graded} bài đã nộp. "Sai" gồm cả bỏ trống và gửi muộn bị loại.
        </p>
      </div>

      <div className="border-border overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-muted-foreground">
            <tr>
              <th className="p-2 text-left font-medium">Câu</th>
              <th className="p-2 text-left font-medium">Part</th>
              <th className="p-2 text-right font-medium">Sai</th>
              <th className="p-2 text-left font-medium">Tỉ lệ</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((s) => {
              const percent = graded > 0 ? Math.round((s.wrong / graded) * 100) : 0
              return (
                <tr key={s.question_no} className="border-border border-t">
                  <td className="p-2 font-medium tabular-nums">{s.question_no}</td>
                  <td className="text-muted-foreground p-2">{s.part}</td>
                  <td className="p-2 text-right tabular-nums">
                    {s.wrong}/{graded}
                  </td>
                  <td className="p-2">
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
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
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
    </section>
  )
}
