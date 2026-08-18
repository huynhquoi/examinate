/**
 * Xác nhận mở xem lại.
 *
 * ─── VÌ SAO PHẢI HỎI LẠI ────────────────────────────────────────────────────
 *
 * Mở review là cho học sinh thấy đáp án. Mở lúc lớp còn 5 em đang thi nghĩa là 25 em
 * đã nộp có đáp án đầy đủ trong tay, và các em đó nhắn cho nhau trong 30 giây (§8).
 * Không hoàn tác được về mặt thực tế — đóng lại không xoá được thứ người ta đã đọc.
 *
 * Nên hộp này nói SỐ EM CHƯA NỘP, không chỉ nói "bạn có chắc không".
 *
 * ─── NÚT "CHƯA MỞ" LÀ `<button>` THÔ, KHÔNG PHẢI `<Button>` ────────────────
 *
 * Nó cần giữ `ref` để focus trap (`cancelRef`) hoạt động — `Button` (`ui/button.tsx`)
 * là function component thường, KHÔNG bọc `forwardRef`, nên gắn `ref` vào nó sẽ luôn
 * ra `null` và im lặng phá focus trap. Style bằng `buttonVariants` để vẫn khớp giao
 * diện mà không đổi phần tử DOM giữ ref.
 */
import { useEffect, useRef } from 'react'
import { TriangleAlert } from 'lucide-react'
import { Button, buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type Props = {
  submittedCount: number
  notSubmittedCount: number
  onConfirm: () => void
  onCancel: () => void
  pending: boolean
  error: string | null
}

export function UnlockReviewDialog({
  submittedCount,
  notSubmittedCount,
  onConfirm,
  onCancel,
  pending,
  error,
}: Props) {
  const cancelRef = useRef<HTMLButtonElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const returnFocusTo = useRef<Element | null>(null)

  useEffect(() => {
    returnFocusTo.current = document.activeElement
    cancelRef.current?.focus()
    return () => {
      const back = returnFocusTo.current
      if (back instanceof HTMLElement) back.focus()
    }
  }, [])

  // Cùng khuôn focus trap với `SubmitConfirm` — `aria-modal` là lời hứa phải giữ.
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      if (!pending) onCancel()
      return
    }
    if (e.key !== 'Tab') return
    const focusable = boxRef.current?.querySelectorAll<HTMLElement>('button:not([disabled])')
    if (!focusable || focusable.length === 0) return
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }

  const risky = notSubmittedCount > 0

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="unlock-review-title"
      onKeyDown={onKeyDown}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    >
      <div
        ref={boxRef}
        className="w-full max-w-md space-y-4 rounded-xl border-[1.5px] border-border bg-card p-6"
      >
        <h2 id="unlock-review-title" className="text-lg font-semibold">
          Mở xem lại cho {submittedCount} bài đã nộp?
        </h2>

        <p className="text-sm">
          Học sinh sẽ thấy <strong>đáp án đúng, giải thích và lời thoại</strong> của những bài
          này.
        </p>

        {risky ? (
          <p className="flex items-start gap-1.5 rounded-lg bg-destructive/10 p-4 text-sm text-destructive">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" />
            <span>
              <strong>Còn {notSubmittedCount} em chưa nộp.</strong> Mở lúc này thì{' '}
              {submittedCount} em đã nộp có đáp án trong tay khi các em kia còn đang làm. Nên chờ
              cả lớp nộp xong.
            </span>
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            Cả lớp đã nộp — đây là lúc an toàn để mở.
          </p>
        )}

        {error !== null && (
          <p className="rounded-lg bg-destructive/10 p-4 text-sm text-destructive">{error}</p>
        )}

        <div className="flex justify-end gap-2">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            disabled={pending}
            className={cn(buttonVariants({ variant: 'outline' }))}
          >
            Chưa mở
          </button>
          <Button type="button" onClick={onConfirm} disabled={pending}>
            {pending ? 'Đang mở…' : 'Mở xem lại'}
          </Button>
        </div>
      </div>
    </div>
  )
}
