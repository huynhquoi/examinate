/**
 * Chặn rời trang làm bài (`/practice/:examId/do`, `/dictation/:examId/:groupId`) bằng
 * BẤT CỨ CÁCH NÀO — Back, sidebar, gõ URL khác trong app (predicate `useBlocker`) lẫn
 * đóng tab/F5/gõ URL ngoài SPA (`beforeunload`). Yêu cầu user nguyên văn (phase-00
 * Context Links): "thoát bằng bất cứ cách nào ví dụ như tắt trang, thoát page". Chặn
 * LUÔN trong lúc mount, không chỉ khi đã chọn câu — plan.md "Trục chung" #3.
 *
 * `useBlocker` CHỈ chạy trong data router (`createBrowserRouter` + `RouterProvider`,
 * xem `src/app.tsx`) — hook này ném lỗi runtime nếu app còn dùng `<BrowserRouter>`
 * thường (phase-00 Rollback).
 *
 * Predicate đọc `allowRef` (KHÔNG phải state): `allowLeave()` phải có hiệu lực NGAY
 * trong cùng tick gọi `navigate()` theo sau — nếu đi qua `useState`, React chưa kịp
 * commit re-render trước khi router evaluate predicate, blocker vẫn chặn nhầm lượt
 * điều hướng hợp lệ (nộp bài / tự nộp hết giờ / "Thoát" đã xác nhận).
 *
 * So `pathname` + `search` giữa `currentLocation`/`nextLocation`: hook chỉ mount ở trang
 * làm bài, và ở đó query LÀ phạm vi lượt (`do?parts=&timer=`) — đổi query = `practiceStart`
 * lại = mất bài đang làm, nên cũng phải qua modal. Chỉ đổi hash thì không tính.
 *
 * `enabled` (mặc định `true`): `false` = CHƯA có bài nào để mất (đang `starting`, hoặc
 * màn lỗi của `practice-start` — token chết, GV vừa ẩn đề) → không modal, không
 * `beforeunload`. Không có tham số này, màn lỗi không-thử-lại-được là ngõ cụt: "Thử lại"
 * lỗi mãi, lối ra duy nhất là modal "Bài làm sẽ không được lưu" dù chưa có bài nào.
 */
import { useCallback, useEffect, useRef } from 'react'
import { useBlocker } from 'react-router-dom'
import { shouldBlockLeave } from './should-block-leave-attempt'

export type LeaveAttemptDialogProps = {
  open: boolean
  onStay: () => void
  onLeave: () => void
}

export type LeaveAttemptGuard = {
  /**
   * Gọi TRƯỚC `navigate()` cho một lượt rời trang HỢP LỆ (nộp bài, tự nộp hết giờ,
   * "Thoát" đã xác nhận) — tắt guard cho `useBlocker`. Nếu blocker đang `blocked`
   * (hết giờ tự nộp ngay lúc modal đang mở), `reset()` trước để không kẹt blocker cũ
   * rồi mới để `navigate()` đi (phase-00 Key Insight #7).
   */
  allowLeave: () => void
  /** Props thẳng cho `LeaveAttemptConfirmDialog` — component đó không biết `blocker`. */
  dialogProps: LeaveAttemptDialogProps
}

export function useLeaveAttemptGuard(enabled = true): LeaveAttemptGuard {
  const allowRef = useRef(false)

  const blocker = useBlocker(({ currentLocation, nextLocation }) =>
    shouldBlockLeave({ enabled, allowed: allowRef.current, currentLocation, nextLocation }),
  )

  useEffect(() => {
    if (!enabled) return
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault()
      // Trình duyệt hiện hộp thoại NATIVE dựa trên việc `returnValue` có được set hay
      // không — chuỗi rỗng vẫn đủ kích hoạt. KHÔNG đặt được chữ tùy biến ("Bài làm sẽ
      // không được lưu…") — giới hạn nền tảng, chấp nhận (phase-00 Key Insight #4).
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [enabled])

  const allowLeave = useCallback(() => {
    allowRef.current = true
    if (blocker.state === 'blocked') blocker.reset()
  }, [blocker])

  const onStay = useCallback(() => {
    if (blocker.state === 'blocked') blocker.reset()
  }, [blocker])

  const onLeave = useCallback(() => {
    if (blocker.state === 'blocked') blocker.proceed()
  }, [blocker])

  return {
    allowLeave,
    dialogProps: { open: blocker.state === 'blocked', onStay, onLeave },
  }
}
