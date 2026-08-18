/**
 * Danh sách đề đã import.
 *
 * Có nút "Nhập đề" dẫn sang trang đọc file Excel — KHÔNG phải form gõ 200 câu. Excel
 * vẫn là công cụ soạn đề (§5); trang kia làm ba việc Excel không làm được: đối chiếu với
 * hằng số TOEIC, báo lỗi kèm số dòng, và đưa media lên bucket.
 *
 * `npm run import:exam` vẫn dùng được và vẫn là đường đi cho remote.
 */
import { Inbox, Link2, Pencil, Plus, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { DeleteExamButton } from '@/features/teacher/delete/delete-exam-button'
import { PublishToggle } from '@/features/teacher/publish-toggle'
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
            <p className="text-xs text-muted-foreground">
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
            <Card key={exam.id}>
              <CardContent className="flex flex-wrap items-center gap-x-4 gap-y-3">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <p className="truncate font-medium">{exam.title}</p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {exam.is_published ? (
                      <Badge variant="listening">Đang mở thi</Badge>
                    ) : (
                      // `is_published = false` là cách rút đề sau kỳ thi (§9). Token cũ
                      // thành vô dụng ngay, nên phải thấy được ở đây.
                      <Badge variant="muted">Đã đóng — token không dùng được</Badge>
                    )}
                    {/*
                      Chỗ rủi ro #2 thực sự bị bắt: hộp xác nhận ở PracticeToggle chỉ bảo vệ
                      đúng giây phút bấm, còn badge này là cái làm GV PHÁT HIỆN mình đã bật
                      nhầm ba tuần trước.
                    */}
                    {exam.practice_enabled && <Badge variant="reading">Luyện tập: đang mở</Badge>}
                  </div>
                </div>
                <PublishToggle examId={exam.id} published={exam.is_published} />
                <Button asChild variant="outline" size="sm">
                  <Link to={`/teacher/exams/${exam.id}/edit`}>
                    <Pencil />
                    Xem &amp; sửa
                  </Link>
                </Button>
                <Button asChild size="sm">
                  <Link to={`/teacher/exams/${exam.id}/attempts`}>
                    <Link2 />
                    Sinh link &amp; theo dõi
                  </Link>
                </Button>
                <DeleteExamButton examId={exam.id} examTitle={exam.title} />
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
