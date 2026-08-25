/**
 * Danh sách đề đã import.
 *
 * Có nút "Nhập đề" dẫn sang trang đọc file Excel — KHÔNG phải form gõ 200 câu. Excel
 * vẫn là công cụ soạn đề (§5); trang kia làm ba việc Excel không làm được: đối chiếu với
 * hằng số TOEIC, báo lỗi kèm số dòng, và đưa media lên bucket.
 *
 * `npm run import:exam` vẫn dùng được và vẫn là đường đi cho remote.
 */
import { Inbox, Plus, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { ExamRow } from '@/features/teacher/components/exam-row'
import { useExams } from '@/features/teacher/use-attempts'

export function TeacherExams() {
  const exams = useExams()

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-lg font-semibold">Đề thi</h1>
        <Button asChild size="sm">
          <Link to="/teacher/exams/new">
            <Plus />
            Nhập đề
          </Link>
        </Button>
      </div>

      {exams.isPending && <p className="text-sm text-muted-foreground">Đang tải…</p>}
      {exams.isError && (
        <p className="flex items-center gap-1.5 rounded-lg bg-destructive/10 p-4 text-sm text-destructive">
          <TriangleAlert className="size-4" />
          Không tải được danh sách đề. Tải lại trang.
        </p>
      )}

      {exams.data && exams.data.length === 0 && (
        <Card>
          <CardContent className="space-y-2 text-center">
            <Inbox className="mx-auto size-6 text-muted-foreground" />
            <p className="text-sm font-medium">Chưa có đề nào</p>
            <p className="text-sm text-muted-foreground">
              Bấm <strong>Nhập đề</strong> ở trên: tải file mẫu, điền, rồi tải lên.
              <br />
              Hoặc bằng dòng lệnh:{' '}
              <code className="mt-1 inline-block">
                npm run import:exam -- de.xlsx --media &lt;dir&gt; --title "..."
              </code>
            </p>
          </CardContent>
        </Card>
      )}

      {exams.data && exams.data.length > 0 && (
        <div className="space-y-3">
          {exams.data.map((exam) => (
            <ExamRow key={exam.id} exam={exam} />
          ))}
        </div>
      )}
    </div>
  )
}
