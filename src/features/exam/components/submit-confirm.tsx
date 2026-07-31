/**
 * Xác nhận nộp bài.
 *
 * Nộp bài là hành động KHÔNG hoàn tác được — sau đó `status = submitted` và
 * `start-attempt` không trả đề nữa (§8). Xứng đáng một lần hỏi lại, và xứng đáng
 * nói rõ còn bao nhiêu câu chưa làm: bấm nhầm "Nộp bài" khi còn 40 câu trống là
 * mất điểm không cứu được.
 *
 * ─── `aria-modal` LÀ MỘT LỜI HỨA, PHẢI GIỮ ──────────────────────────────────
 *
 * Khai `aria-modal="true"` mà không bẫy focus là nói dối với screen reader: nó báo
 * "chỉ có hộp này tồn tại" trong khi Tab vẫn chạy ra 100 radio phía sau. Học sinh
 * dùng bàn phím sẽ mất dấu hoàn toàn, và không có Escape thì cách duy nhất để quay
 * lại làm bài là mò chuột.
 *
 * Ba thứ tối thiểu, không dùng thư viện:
 *   1. focus vào nút an toàn ("Quay lại làm bài") khi mở
 *   2. Tab/Shift+Tab quay vòng trong hộp
 *   3. Escape = huỷ
 * Và trả focus về nơi cũ khi đóng, để Tab tiếp tục đúng chỗ đang làm bài.
 */
import { useCallback, useEffect, useRef } from 'react'

type Props = {
  unansweredCount: number
  onConfirm: () => void
  onCancel: () => void
  submitting: boolean
  error: string | null
}

export function SubmitConfirm({
  unansweredCount,
  onConfirm,
  onCancel,
  submitting,
  error,
}: Props) {
  const boxRef = useRef<HTMLDivElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)

  // Chụp element đang focus lúc MỞ, trả lại lúc đóng. `useRef` chứ không state:
  // đổi giá trị này không được kéo theo một lần render.
  const returnFocusTo = useRef<Element | null>(null)

  useEffect(() => {
    returnFocusTo.current = document.activeElement
    // Focus nút HUỶ, không phải nút nộp: Enter theo phản xạ không được nộp mất bài.
    cancelRef.current?.focus()

    return () => {
      const back = returnFocusTo.current
      if (back instanceof HTMLElement) back.focus()
    }
  }, [])

  const onKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Escape') {
        // Đang gửi thì không cho huỷ — request đã bay, huỷ UI chỉ gây hiểu sai.
        if (!submitting) onCancel()
        return
      }
      if (e.key !== 'Tab') return

      const focusable = boxRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      )
      if (!focusable || focusable.length === 0) return

      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      // Quay vòng ở hai đầu. Không chặn Tab ở giữa — thứ tự tự nhiên vẫn đúng.
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    },
    [onCancel, submitting],
  )

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="submit-confirm-title"
      onKeyDown={onKeyDown}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    >
      <div
        ref={boxRef}
        className="bg-card border-border w-full max-w-md space-y-4 rounded-xl border p-6"
      >
        <h2 id="submit-confirm-title" className="text-lg font-semibold">
          Nộp bài?
        </h2>

        {unansweredCount > 0 ? (
          <p className="text-sm">
            Bạn còn <strong className="text-destructive">{unansweredCount} câu</strong> chưa
            trả lời. Nộp bài rồi thì không làm tiếp được.
          </p>
        ) : (
          <p className="text-sm">
            Bạn đã trả lời hết. Nộp bài rồi thì không làm tiếp được.
          </p>
        )}

        {error !== null && (
          <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">{error}</p>
        )}

        <div className="flex justify-end gap-2">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            disabled={submitting}
            className="border-border hover:bg-accent focus-visible:ring-ring rounded-lg border px-4 py-2 text-sm font-medium focus-visible:ring-2 focus-visible:outline-none disabled:opacity-50"
          >
            Quay lại làm bài
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={submitting}
            className="bg-primary text-primary-foreground hover:bg-primary/90 focus-visible:ring-ring rounded-lg px-4 py-2 text-sm font-semibold focus-visible:ring-2 focus-visible:outline-none disabled:opacity-50"
          >
            {submitting ? 'Đang nộp…' : 'Nộp bài'}
          </button>
        </div>
      </div>
    </div>
  )
}
