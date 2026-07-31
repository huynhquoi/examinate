/**
 * Danh sách đề đã import.
 *
 * KHÔNG có nút "tạo đề" ở đây: đề vào bằng importer Excel
 * (`npm run import:exam`, phase 03) vì một đề là 200 câu + media — không phải thứ
 * gõ trong form. Trang này chỉ để chọn đề rồi đi sinh token.
 */
import { Link } from 'react-router-dom'
import { useExams } from '@/features/teacher/use-attempts'

export function TeacherExams() {
  const exams = useExams()

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold">Đề thi</h1>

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
            Đề nhập bằng dòng lệnh, không nhập qua trang web:
            <br />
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
                    <span className="text-destructive">Đã rút — token không dùng được</span>
                  )}
                </p>
              </div>
              <Link
                to={`/teacher/exams/${exam.id}/attempts`}
                className="bg-primary text-primary-foreground hover:bg-primary/90 rounded-lg px-3 py-1.5 text-sm font-semibold"
              >
                Sinh link &amp; theo dõi
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
