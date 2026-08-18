/**
 * Chặn double-click/double-submit — dùng chung cho cả `/teacher` lẫn đường học
 * sinh (`/practice`, `/dictation`, `/j`, `/t`). KHÔNG import `@tanstack/react-query`
 * (CLAUDE.md §7 — subtree học sinh không được chạm thư viện đó), nên hook này
 * dùng được ở mọi nơi mà không phá rào cấu trúc.
 *
 * Ref, KHÔNG PHẢI state, để kiểm tra "đang chạy hay không": state đọc trong
 * closure có thể là giá trị CŨ nếu React chưa kịp commit `disabled` — bấm/Enter
 * hai lần liên tiếp trước khi re-render là bắn hai lời gọi. Đây đúng lỗi đã vá
 * ở `use-exam-import.ts` (commit c503fb8): "Guard cũ dựa vào state `busy`, click
 * nhanh 2 lần tạo 2 đề trùng nhau."
 *
 * `run` bọc quanh HÀM, không bọc quanh sự kiện click — vì một số nơi cần cùng
 * một guard bảo vệ cả nút bấm LẪN một effect auto-submit chạy khi hết giờ (timer
 * gọi thẳng hàm, không qua `onClick`/`disabled` của nút).
 */
import { useCallback, useMemo, useRef, useState } from 'react'

export type SubmitGuard = {
  /** `true` khi một lời gọi `run` đang chạy dở — dùng cho `disabled`/đổi label nút. */
  pending: boolean
  /** Gọi `fn`; lời gọi thứ hai trong lúc `fn` đầu chưa xong sẽ bị bỏ qua im lặng. */
  run: (fn: () => Promise<void>) => Promise<void>
}

export function useSubmitGuard(): SubmitGuard {
  const runningRef = useRef(false)
  const [pending, setPending] = useState(false)

  const run = useCallback(async (fn: () => Promise<void>) => {
    if (runningRef.current) return
    runningRef.current = true
    setPending(true)
    try {
      await fn()
    } finally {
      runningRef.current = false
      setPending(false)
    }
  }, [])

  // Memo hoá object trả về: `run` đã ổn định qua `useCallback([])`, nên object
  // chỉ đổi identity khi `pending` đổi — chỗ nào lỡ đưa cả `guard` (thay vì
  // `guard.run`) vào dependency array của `useCallback`/`useEffect` khác vẫn an
  // toàn, không tạo lại hàm mỗi lần render.
  return useMemo(() => ({ pending, run }), [pending, run])
}
