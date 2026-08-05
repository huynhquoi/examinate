/**
 * Màn hình chờ trước phần Nghe.
 *
 * Nút "Bắt đầu" ở đây là USER GESTURE bắt buộc để qua autoplay policy của trình
 * duyệt (§6) — không được có logic nào gọi `play()` trước khi học sinh bấm.
 *
 * Nó cũng là mốc đồng hồ 45 phút bắt đầu chạy, nên phải nói rõ TRƯỚC khi bấm rằng
 * không dừng lại được. Một học sinh bấm thử "xem nó là gì" rồi mất 45 phút là lỗi
 * của màn hình này, không phải của em ấy.
 */
import { cn } from '@/lib/utils'

type Props = {
  examTitle: string
  preload: { ready: boolean; progress: number; failed: boolean }
  /**
   * Có phải chờ preload xong mới cho bấm không.
   *
   * `false` khi đề có phần mở đầu: học sinh nghe hai đoạn kia trong lúc đoạn Part 1
   * tải nền, nên chặn ở đây chỉ là bắt chờ hai lần cùng một thứ.
   */
  waitForPreload: boolean
  /** Đổi câu chữ: nút này có phải mốc đồng hồ hay không. */
  hasIntro: boolean
  starting: boolean
  error: string | null
  onStart: () => void
}

export function ListeningStartScreen({
  examTitle,
  preload,
  waitForPreload,
  hasIntro,
  starting,
  error,
  onStart,
}: Props) {
  const percent = Math.round(preload.progress * 100)

  return (
    <div className="flex min-h-svh items-center justify-center p-6">
      <div className="border-border bg-card w-full max-w-lg space-y-5 rounded-xl border p-6">
        <div className="space-y-1">
          <p className="text-muted-foreground text-xs tracking-wide uppercase">Phần Nghe</p>
          <h1 className="text-xl font-semibold">{examTitle}</h1>
        </div>

        {/* Nói hết những gì không thể hoàn tác, TRƯỚC khi có nút để bấm. */}
        <ul className="space-y-2 text-sm">
          <li className="flex gap-2">
            <span aria-hidden>•</span>
            <span>
              Phần Nghe dài <strong>45 phút</strong>, phát <strong>liền một mạch</strong> từ Part 1
              đến Part 4.
            </span>
          </li>
          <li className="flex gap-2">
            <span aria-hidden>•</span>
            <span>
              <strong>Không tạm dừng, không nghe lại được.</strong> Giống băng thi thật.
            </span>
          </li>
          <li className="flex gap-2">
            <span aria-hidden>•</span>
            <span>
              {hasIntro ? (
                <>
                  Trước khi vào bài có <strong>phần chỉnh âm lượng và hướng dẫn</strong>. Đồng hồ
                  chỉ chạy khi bạn bấm nút cuối cùng — chưa vội.
                </>
              ) : (
                <>
                  Đồng hồ bắt đầu chạy <strong>ngay khi bạn bấm</strong>. Tải lại trang cũng không
                  dừng được.
                </>
              )}
            </span>
          </li>
          <li className="flex gap-2">
            <span aria-hidden>•</span>
            <span>Hết 45 phút sẽ tự chuyển sang phần Đọc.</span>
          </li>
        </ul>

        {/* Tiến trình preload: học sinh cần biết vì sao nút chưa bấm được. */}
        {waitForPreload && !preload.ready && (
          <div className="space-y-1.5">
            <div className="bg-muted h-1.5 w-full overflow-hidden rounded-full">
              <div
                className="bg-primary h-full transition-[width] duration-300"
                style={{ width: `${Math.max(4, percent)}%` }}
              />
            </div>
            <p className="text-muted-foreground text-xs">
              Đang tải audio Part 1… {percent}% — chờ tải xong mới bấm được, để bạn không mất
              giờ oan.
            </p>
          </div>
        )}

        {preload.failed && (
          <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">
            Không tải trước được audio. Bạn vẫn bắt đầu được — audio sẽ thử tải lại khi phát.
            Nếu không nghe thấy gì, báo giáo viên ngay.
          </p>
        )}

        {error !== null && (
          <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">{error}</p>
        )}

        <button
          type="button"
          onClick={onStart}
          disabled={(waitForPreload && !preload.ready) || starting}
          className={cn(
            'w-full rounded-lg px-4 py-3 text-sm font-semibold',
            'bg-primary text-primary-foreground hover:bg-primary/90',
            'focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none',
            'disabled:opacity-50',
          )}
        >
          {starting
            ? 'Đang bắt đầu…'
            : waitForPreload && !preload.ready
              ? 'Đang tải audio…'
              : 'Bắt đầu phần Nghe'}
        </button>
      </div>
    </div>
  )
}
