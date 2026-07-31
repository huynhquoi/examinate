/**
 * Màn hình sau khi nộp bài. CLAUDE.md §8.
 *
 * Chỉ ĐIỂM. Không `correct_answer`, không `explanation`, không `transcript` — chúng
 * chỉ lộ khi GV mở `review_unlocked_at` cho từng attempt, và trang xem lại là
 * phase 09 (đường đi khác).
 */
import type { AttemptScore } from '../exam-types'

export function SubmittedScreen({ score }: { score: AttemptScore }) {
  const hasScore = score.scaledReading !== null || score.scaledListening !== null

  return (
    <div className="flex min-h-svh items-center justify-center p-8">
      <div className="max-w-md space-y-3 text-center">
        <p className="text-lg font-semibold">Bạn đã nộp bài</p>

        {/*
          Hiển thị theo TỪNG SECTION có điểm, không khoá vào `total`.
          Đề Reading-only cố ý để `total = NULL` (nó không phải tổng TOEIC — cộng điểm
          sàn Listening vào là nói dối), nên nếu chỉ xét `total` thì một bài đã chấm
          xong vẫn hiện "đang chờ chấm". Xem `grade_attempt`.
        */}
        {hasScore ? (
          <div className="space-y-1 text-sm">
            {score.total !== null && <p className="text-3xl font-bold">{score.total}</p>}
            <div className="text-muted-foreground space-y-0.5">
              {score.scaledListening !== null && (
                <p>
                  Listening{' '}
                  <span className="text-foreground font-semibold">{score.scaledListening}</span>
                  {score.rawListening !== null && ` (${score.rawListening} câu đúng)`}
                </p>
              )}
              {score.scaledReading !== null && (
                <p>
                  Reading{' '}
                  <span className="text-foreground font-semibold">{score.scaledReading}</span>
                  {score.rawReading !== null && ` (${score.rawReading} câu đúng)`}
                </p>
              )}
            </div>
            {score.total === null && (
              <p className="text-muted-foreground pt-1 text-xs">
                Đề này chỉ có phần Reading nên không có điểm tổng TOEIC.
              </p>
            )}
          </div>
        ) : (
          <p className="text-muted-foreground text-sm">
            Bài đang chờ chấm. Giáo viên sẽ thông báo điểm sau.
          </p>
        )}
      </div>
    </div>
  )
}
