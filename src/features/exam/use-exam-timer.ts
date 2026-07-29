/**
 * Đồng hồ đếm ngược. CHỈ HIỂN THỊ — NEVER #3.
 *
 * Server là nguồn sự thật của deadline. Đồng hồ này hết trước server một giây
 * cũng không cắt bài của ai: nó chỉ gọi `onExpire` để UI tự nộp, và server vẫn
 * clamp theo `server_synced_at` khi chấm (CLAUDE.md §7).
 *
 * Toán nằm trong `timer-math.ts` (hàm thuần, có test riêng). Hook này chỉ lo
 * `setInterval` và vòng đời.
 */
import { useEffect, useRef, useState } from 'react'
import { computeClockSkewMs, secondsUntil } from './timer-math'

export type ExamTimerApi = {
  /** Giây còn lại. `null` = chưa có deadline cho section này. */
  secondsRemaining: number | null
  expired: boolean
}

export function useExamTimer(
  deadlineIso: string | null,
  serverNowIso: string,
  onExpire?: () => void,
): ExamTimerApi {
  /**
   * Đo lệch giờ MỘT LẦN, lúc nhận payload.
   *
   * `useRef` + initializer chứ không `useState`: giá trị này không bao giờ đổi
   * trong một phiên, và đo lại mỗi render sẽ trộn thêm nhiễu độ trễ mạng.
   */
  const skewRef = useRef<number | null>(null)
  if (skewRef.current === null) {
    skewRef.current = computeClockSkewMs(serverNowIso, Date.now())
  }
  const skewMs = skewRef.current

  const [secondsRemaining, setSecondsRemaining] = useState<number | null>(() =>
    secondsUntil(deadlineIso, Date.now(), skewMs),
  )

  // `onExpire` thường là arrow function mới mỗi render. Qua ref để nó không
  // làm effect dưới đây tháo/gắn lại đồng hồ mỗi giây.
  const onExpireRef = useRef(onExpire)
  onExpireRef.current = onExpire

  useEffect(() => {
    if (deadlineIso === null) {
      setSecondsRemaining(null)
      return
    }

    /** Chỉ gọi `onExpire` MỘT LẦN — auto-submit hai lần là hai request nộp bài. */
    let fired = false

    const tick = () => {
      const left = secondsUntil(deadlineIso, Date.now(), skewMs)
      setSecondsRemaining(left)
      if (left === 0 && !fired) {
        fired = true
        onExpireRef.current?.()
      }
    }

    tick() // Đừng chờ 1 giây mới hiện số đầu tiên.
    /**
     * 500ms chứ không phải 1000ms.
     *
     * `setInterval` bị trình duyệt tiết chế (tab nền bị hạ xuống ~1/s hoặc chậm
     * hơn) và bản thân nó vốn trôi. Nhịp 1000ms sẽ làm đồng hồ nhảy 2 giây một
     * cách thấy được. Mỗi tick chỉ tính lại từ `Date.now()` — không cộng dồn — nên
     * tăng nhịp không tích luỹ sai số, chỉ làm số hiển thị mượt hơn.
     */
    const id = window.setInterval(tick, 500)
    return () => window.clearInterval(id)
  }, [deadlineIso, skewMs])

  return {
    secondsRemaining,
    expired: secondsRemaining === 0,
  }
}
