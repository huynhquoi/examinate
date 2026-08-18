/**
 * `/t/:token` — cổng vào DUY NHẤT của học sinh. Không auth, không tài khoản (§4).
 *
 * Route này chỉ lo vòng đời: gọi `start-attempt`, phân nhánh theo `phase`, và xử
 * lý loading/lỗi. Việc làm bài nằm trong `ReadingExam`.
 *
 * KHÔNG có TanStack Query ở đây (CLAUDE.md §7) — `QueryClientProvider` chỉ tồn
 * tại trong subtree `/teacher`, nên route này về mặt cấu trúc không chạm tới nó.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useSubmitGuard } from '@/hooks/use-submit-guard'
import { InvalidTokenError, MalformedPayloadError, startAttempt } from '@/features/exam/exam-api'
import { forgetJoinToken } from '@/features/exam/join-token-store'
import { startListening } from '@/features/exam/audio/listening-api'
import { isSubmitted, type StartAttemptResult } from '@/features/exam/exam-types'
import { ListeningExam } from '@/features/exam/listening-exam'
import { ListeningGate } from '@/features/exam/components/listening-gate'
import { ReadingExam } from '@/features/exam/reading-exam'
import { ResultView } from '@/features/result/result-view'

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

  const describe = useCallback((err: unknown): string => {
    if (err instanceof InvalidTokenError) {
      /*
       * Token chết → QUÊN nó trong localStorage, bằng không em ấy bị khoá ngoài.
       *
       * Học sinh chỉ có `/j/:slug` trong Zalo. Nếu GV xoá lượt thi (nút đó có thật),
       * token nhớ trong máy thành vô dụng — mà `/j/:slug` thấy có token là chuyển
       * thẳng sang đây, nên em ấy sẽ đi vòng vào đúng màn hình lỗi này mãi và không
       * bao giờ gặp lại form nhập tên. Xoá token đi thì lần mở link kế tiếp hỏi tên
       * như lần đầu, và em ấy vào lại được.
       */
      if (token !== undefined) forgetJoinToken(token)
      return `${err.message} Mở lại link lớp giáo viên đã gửi để vào bằng họ tên.`
    }
    if (err instanceof MalformedPayloadError) {
      // Lỗi phía server/triển khai, không phải lỗi mạng — bảo học sinh thử lại mãi
      // là vô ích. Nói thẳng để em ấy gọi giáo viên.
      return `${err.message} Báo giáo viên — tải lại trang sẽ không giúp được.`
    }
    return 'Không tải được đề. Kiểm tra kết nối rồi tải lại trang.'
  }, [token])

  useEffect(() => {
    if (!token || startedRef.current) return
    startedRef.current = true

    startAttempt(token)
      .then(setResult)
      .catch((err: unknown) => setError(describe(err)))
  }, [describe, token])

  /**
   * Fetch lại trạng thái + nội dung được phép thấy.
   *
   * Cần thiết từ phase 07: payload giờ lọc theo phase (`_shared/exam-sections.ts`),
   * nên hết phần Nghe phải gọi lại mới có Part 5–7. Đây là đánh đổi của việc đóng lỗ
   * "đọc Reading sớm 45 phút" — xem quyết định H1.
   */
  const reload = useCallback(() => {
    startAttempt(token!)
      .then(setResult)
      .catch((err: unknown) => setError(describe(err)))
  }, [describe, token])

  /** Bấm "Bắt đầu phần Nghe" — mốc đồng hồ 45 phút bắt đầu chạy. */
  const guard = useSubmitGuard()
  const [startError, setStartError] = useState<string | null>(null)
  const beginListening = useCallback(() => {
    setStartError(null)
    void guard.run(async () => {
      try {
        const result = await startListening(token!)
        setResult(result)
      } catch (err) {
        setStartError(describe(err))
      }
    })
  }, [describe, guard.run, token])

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

  // Đã nộp: chỉ có điểm, không có đề (§8).
  /**
   * Đã nộp → trang kết quả, và nó tự fetch `get-result`.
   *
   * KHÔNG dùng `result.score` mà `start-attempt` vừa trả: `get-result` là cổng duy
   * nhất biết `review_unlocked_at`, và nó trả thêm breakdown theo part. Một round-trip
   * nữa ở đây không đáng kể — học sinh đã nộp bài, không còn đồng hồ nào chạy.
   */
  if (isSubmitted(result)) return <ResultView token={token!} />

  if (result.phase === 'listening') {
    return (
      <ListeningExam
        token={token}
        session={result}
        // Hết 45 phút (hoặc hết audio) → fetch lại để lấy nội dung phần Đọc.
        // Server tự đóng dấu `reading_started_at` neo vào lúc Listening THỰC SỰ hết,
        // không phải lúc request này tới — nên chuyển muộn không ăn vào giờ Đọc.
        onSectionEnd={reload}
      />
    )
  }

  /**
   * `not_started` chỉ còn xảy ra với đề CÓ audio: `start-attempt` cố ý không đóng
   * dấu, chờ user gesture (§6 — autoplay policy) và chờ preload xong.
   *
   * Đề Reading-only được đóng dấu ngay trong `start-attempt` nên không vào đây.
   */
  if (result.phase === 'not_started') {
    return (
      <ListeningGate
        session={result}
        starting={guard.pending}
        error={startError}
        onStart={beginListening}
      />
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
