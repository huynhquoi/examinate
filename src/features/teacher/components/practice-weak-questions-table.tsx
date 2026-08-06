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
import { cn } from '@/lib/utils'
import type { PracticeWeakQuestion } from '../use-practice-stats'

export function PracticeWeakQuestionsTable({ stats }: { stats: PracticeWeakQuestion[] }) {
  const missed = stats.filter((s) => s.times_wrong > 0)

  if (missed.length === 0) {
    return (
      <p className="border-border bg-card text-muted-foreground rounded-xl border p-4 text-sm">
        Đề này em ấy chưa sai câu nào.
      </p>
    )
  }

  return (
    <div className="border-border overflow-x-auto rounded-xl border">
      <table className="w-full text-sm">
        <thead className="bg-muted/50 text-muted-foreground">
          <tr>
            <th className="p-2 text-left font-medium">Câu</th>
            <th className="p-2 text-left font-medium">Part</th>
            <th className="p-2 text-right font-medium">Đã làm</th>
            <th className="p-2 text-right font-medium">Sai</th>
            <th className="p-2 text-left font-medium">Tỉ lệ</th>
          </tr>
        </thead>
        <tbody>
          {missed.map((s) => {
            const percent =
              s.times_answered > 0 ? Math.round((s.times_wrong / s.times_answered) * 100) : 0
            return (
              <tr key={`${s.part}-${s.question_no}`} className="border-border border-t">
                <td className="p-2 font-medium tabular-nums">{s.question_no}</td>
                <td className="text-muted-foreground p-2">{s.part}</td>
                <td className="p-2 text-right tabular-nums">{s.times_answered}</td>
                <td className="p-2 text-right tabular-nums">{s.times_wrong}</td>
                <td className="p-2">
                  <div className="flex items-center gap-2">
                    <div className="bg-muted h-1.5 w-24 overflow-hidden rounded-full">
                      <div
                        className={cn('h-full rounded-full', percent >= 70 ? 'bg-destructive' : 'bg-primary')}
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
  )
}
