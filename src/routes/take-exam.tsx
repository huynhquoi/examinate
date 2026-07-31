/**
 * `/t/:token` — cổng vào DUY NHẤT của học sinh. Không auth, không tài khoản (§4).
 *
 * Route này chỉ lo vòng đời: gọi `start-attempt`, phân nhánh theo `phase`, và xử
 * lý loading/lỗi. Việc làm bài nằm trong `ReadingExam`.
 *
 * KHÔNG có TanStack Query ở đây (CLAUDE.md §7) — `QueryClientProvider` chỉ tồn
 * tại trong subtree `/teacher`, nên route này về mặt cấu trúc không chạm tới nó.
 */
import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { InvalidTokenError, MalformedPayloadError, startAttempt } from '@/features/exam/exam-api'
import { isSubmitted, type StartAttemptResult } from '@/features/exam/exam-types'
import { ReadingExam } from '@/features/exam/reading-exam'

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-svh items-center justify-center p-8">
      <div className="max-w-md space-y-3 text-center">{children}</div>
    </div>
  )
}

export function TakeExam() {
  const { token } = useParams<{ token: string }>()
  const [result, setResult] = useState<StartAttemptResult | null>(null)
  const [error, setError] = useState<string | null>(null)

  /**
   * StrictMode chạy effect HAI LẦN ở dev. `start-attempt` đóng dấu mốc bắt đầu,
   * nên bắn hai lần là ghi hai lần — server đã chặn bằng `is null` guard (gọi lại
   * không reset đồng hồ), nhưng vẫn không nên bắn request thừa.
   *
   * CỐ Ý KHÔNG có cờ `alive` huỷ ở cleanup. Ghép cờ đó với ref chống-lặp này là
   * một cái bẫy đã sập một lần: StrictMode tháo effect lần đầu → `alive = false`,
   * rồi lần chạy thứ hai bị ref chặn nên không bắn request mới → request DUY NHẤT
   * đang bay bị bỏ kết quả, và màn hình treo ở "Đang tải đề…" vĩnh viễn.
   *
   * React 18 không còn cảnh báo setState sau unmount, nên không cần cờ đó nữa.
   */
  const startedRef = useRef(false)

  useEffect(() => {
    if (!token || startedRef.current) return
    startedRef.current = true

    startAttempt(token)
      .then(setResult)
      .catch((err: unknown) => {
        if (err instanceof InvalidTokenError) {
          setError(err.message)
        } else if (err instanceof MalformedPayloadError) {
          // Lỗi phía server/triển khai, không phải lỗi mạng — bảo học sinh thử lại
          // mãi là vô ích. Nói thẳng để em ấy gọi giáo viên.
          setError(`${err.message} Báo giáo viên — tải lại trang sẽ không giúp được.`)
        } else {
          setError('Không tải được đề. Kiểm tra kết nối rồi tải lại trang.')
        }
      })
  }, [token])

  if (!token) {
    return (
      <Centered>
        <p className="text-lg font-semibold">Link không hợp lệ</p>
      </Centered>
    )
  }

  if (error !== null) {
    return (
      <Centered>
        <p className="text-lg font-semibold">Không vào được bài thi</p>
        <p className="text-muted-foreground text-sm">{error}</p>
      </Centered>
    )
  }

  if (result === null) {
    return (
      <Centered>
        <p className="text-muted-foreground text-sm">Đang tải đề…</p>
      </Centered>
    )
  }

  // ── Đã nộp: chỉ có điểm, không có đề (§8) ─────────────────────────────────
  if (isSubmitted(result)) {
    const { score } = result
    return (
      <Centered>
        <p className="text-lg font-semibold">Bạn đã nộp bài</p>
        {/*
          Hiển thị theo TỪNG SECTION có điểm, không khoá vào `total`.
          Đề Reading-only cố ý để `total = NULL` (nó không phải tổng TOEIC — cộng
          điểm sàn Listening vào là nói dối), nên nếu chỉ xét `total` thì một bài đã
          chấm xong vẫn hiện "đang chờ chấm". Xem `grade_attempt`.
        */}
        {score.scaledReading !== null || score.scaledListening !== null ? (
          <div className="space-y-1 text-sm">
            {score.total !== null && <p className="text-3xl font-bold">{score.total}</p>}
            <div className="text-muted-foreground space-y-0.5">
              {score.scaledListening !== null && (
                <p>
                  Listening <span className="text-foreground font-semibold">{score.scaledListening}</span>
                  {score.rawListening !== null && ` (${score.rawListening} câu đúng)`}
                </p>
              )}
              {score.scaledReading !== null && (
                <p>
                  Reading <span className="text-foreground font-semibold">{score.scaledReading}</span>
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
        {/*
          Đáp án và giải thích KHÔNG hiện ở đây. Chúng chỉ lộ khi GV mở
          `review_unlocked_at` cho từng attempt (§8) — trang xem lại là phase 09.
        */}
      </Centered>
    )
  }

  /**
   * Listening là phase 07.
   *
   * Không tự nhảy sang Reading: `listening_started_at` đã đóng dấu ở server, nhảy
   * qua là học sinh mất trọn 45 phút Listening mà không có cách lấy lại. Đề
   * Reading-only vào thẳng `reading` nên đường thi thật ở phase này không đụng nhánh này.
   */
  if (result.phase === 'listening') {
    return (
      <Centered>
        <p className="text-lg font-semibold">Phần Listening chưa khả dụng</p>
        <p className="text-muted-foreground text-sm">
          Phần nghe sẽ được triển khai ở phase 07. Báo giáo viên để được cấp lại lượt thi.
        </p>
      </Centered>
    )
  }

  if (result.phase === 'not_started') {
    // `start-attempt` đóng dấu mốc bắt đầu, nên phase này chỉ xuất hiện khi việc
    // đóng dấu thất bại — một sự cố server, không phải trạng thái bình thường.
    return (
      <Centered>
        <p className="text-lg font-semibold">Không bắt đầu được bài thi</p>
        <p className="text-muted-foreground text-sm">Tải lại trang. Nếu vẫn lỗi, báo giáo viên.</p>
      </Centered>
    )
  }

  /**
   * `reading` và `time_up` cùng vào màn hình làm bài.
   *
   * `time_up` KHÔNG bị chặn ở đây: server vẫn nhận submit muộn và clamp theo
   * `server_synced_at` (§7). Chặn là mất trắng phần bài đã làm — đúng cái mà quy
   * tắc clamp tồn tại để tránh. Đồng hồ sẽ hiện 00:00 và tự nộp ngay.
   */
  return (
    <ReadingExam
      token={token}
      session={result}
      // Điểm THẬT từ `submit-attempt`, không phải placeholder null như trước.
      onSubmitted={(score) => setResult({ phase: 'submitted', score })}
    />
  )
}
