import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import type { ReviewQuestion } from '../result-types'
import { classifyPracticeQuestion, type PartResultSummary } from './summarize-practice-result'

const CHIP_CLASS = {
  correct: 'bg-emerald-500/15 border-emerald-500/50 text-emerald-800 dark:text-emerald-300',
  wrong: 'bg-destructive/15 border-destructive/50 text-destructive',
  skipped: 'bg-muted border-border text-muted-foreground',
} as const

type Props = {
  byPart: PartResultSummary[]
  questions: ReviewQuestion[]
}

export function PartAnalysisTable({ byPart, questions }: Props) {
  if (byPart.length === 0) return null

  return (
    <section className="border-border bg-card space-y-3 rounded-xl border p-4">
      <h2 className="text-sm font-semibold">Phân tích chi tiết theo Part</h2>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Part</TableHead>
            <TableHead className="text-right">Đúng</TableHead>
            <TableHead className="text-right">Sai</TableHead>
            <TableHead className="text-right">Bỏ qua</TableHead>
            <TableHead className="text-right">Độ chính xác</TableHead>
            <TableHead>Từng câu</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {byPart.map((row) => {
            const total = row.correct + row.wrong + row.skipped
            const accuracy = total > 0 ? Math.round((row.correct / total) * 100) : 0
            const rowQuestions = questions
              .filter((q) => q.part === row.part)
              .sort((a, b) => a.question_no - b.question_no)

            return (
              <TableRow key={row.part}>
                <TableCell className="font-medium">Part {row.part}</TableCell>
                <TableCell className="text-right tabular-nums">{row.correct}</TableCell>
                <TableCell className="text-right tabular-nums">{row.wrong}</TableCell>
                <TableCell className="text-right tabular-nums">{row.skipped}</TableCell>
                <TableCell className="text-right tabular-nums">{accuracy}%</TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    {rowQuestions.map((q) => {
                      const status = classifyPracticeQuestion(q)
                      return (
                        <span
                          key={q.id}
                          title={`Câu ${q.question_no}`}
                          className={cn(
                            'flex h-6 w-6 items-center justify-center rounded border text-xs font-medium tabular-nums',
                            CHIP_CLASS[status],
                          )}
                        >
                          {q.question_no}
                        </span>
                      )
                    })}
                  </div>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </section>
  )
}
