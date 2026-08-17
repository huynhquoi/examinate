/**
 * Danh sách đề đã import.
 *
 * Có nút "Nhập đề" dẫn sang trang đọc file Excel — KHÔNG phải form gõ 200 câu. Excel
 * vẫn là công cụ soạn đề (§5); trang kia làm ba việc Excel không làm được: đối chiếu với
 * hằng số TOEIC, báo lỗi kèm số dòng, và đưa media lên bucket.
 *
 * `npm run import:exam` vẫn dùng được và vẫn là đường đi cho remote.
 */
import { Link } from 'react-router-dom'
import { DeleteExamButton } from '@/features/teacher/delete/delete-exam-button'
import { PublishToggle } from '@/features/teacher/publish-toggle'
import { useExams } from '@/features/teacher/use-attempts'

export function TeacherExams() {
  const exams = useExams()

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-lg font-semibold">Đề thi</h1>
        <Link
          to="/teacher/exams/new"
          className="bg-primary text-primary-foreground hover:bg-primary/90 rounded-lg px-3 py-1.5 text-sm font-semibold"
        >
          Nhập đề
        </Link>
      </div>

      {exams.isPending && <p className="text-muted-foreground text-sm">Đang tải…</p>}
      {exams.isError && (
        <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">
          Không tải được danh sách đề. Tải lại trang.
        </p>
      )}

      {exams.data && exams.data.length === 0 && (
        <div className="border-border bg-card space-y-2 rounded-xl border p-6 text-center">
          <p className="text-sm font-medium">Chưa có đề nào</p>
          <p className="text-muted-foreground text-xs">
            Bấm <strong>Nhập đề</strong> ở trên: tải file mẫu, điền, rồi tải lên.
            <br />
            Hoặc bằng dòng lệnh:{' '}
            <code className="mt-1 inline-block">
              npm run import:exam -- de.xlsx --media &lt;dir&gt; --title "..."
            </code>
          </p>
        </div>
      )}

      {exams.data && exams.data.length > 0 && (
        <ul className="space-y-2">
          {exams.data.map((exam) => (
            <li
              key={exam.id}
              className="border-border bg-card flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border p-4"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{exam.title}</p>
                <p className="text-muted-foreground mt-0.5 text-xs">
                  {exam.is_published ? (
                    'Đang mở'
                  ) : (
                    // `is_published = false` là cách rút đề sau kỳ thi (§9). Token cũ
                    // thành vô dụng ngay, nên phải thấy được ở đây.
                    <span className="text-destructive">Chưa mở — token không dùng được</span>
                  )}
                </p>
                {/*
                  Chỗ rủi ro #2 thực sự bị bắt: hộp xác nhận ở PracticeToggle chỉ bảo vệ
                  đúng giây phút bấm, còn badge này là cái làm GV PHÁT HIỆN mình đã bật
                  nhầm ba tuần trước.
                */}
                {exam.practice_enabled && (
                  <span className="mt-1 inline-block rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    Luyện tập: đang mở
                  </span>
                )}
              </div>
              <PublishToggle examId={exam.id} published={exam.is_published} />
              <Link
                to={`/teacher/exams/${exam.id}/edit`}
                className="border-border rounded-lg border px-3 py-1.5 text-sm font-medium hover:bg-accent"
              >
                Xem &amp; sửa
              </Link>
              <Link
                to={`/teacher/exams/${exam.id}/attempts`}
                className="bg-primary text-primary-foreground hover:bg-primary/90 rounded-lg px-3 py-1.5 text-sm font-semibold"
              >
                Sinh link &amp; theo dõi
              </Link>
              <DeleteExamButton examId={exam.id} examTitle={exam.title} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
