/**
 * Thanh trên cùng: đồng hồ, tình trạng lưu, nút nộp bài.
 *
 * Đồng hồ CHỈ HIỂN THỊ (NEVER #3). Tình trạng lưu là thứ cần nói thật với học
 * sinh: mất mạng mà im lặng thì em ấy làm tiếp hai tiếng rồi mới biết.
 */
import { cn } from '@/lib/utils'
import { COUNTDOWN_WARNING_SECONDS, formatCountdown } from '../timer-math'
import type { SyncStatus } from '../use-answer-sync'

type Props = {
  title: string
  secondsRemaining: number | null
  syncStatus: SyncStatus
  lastSyncedAt: Date | null
  storageAvailable: boolean
  answeredCount: number
  totalCount: number
  onSubmit: () => void
  submitting: boolean
}

/** Chữ hiển thị cho từng trạng thái sync. */
function syncLabel(status: SyncStatus, lastSyncedAt: Date | null): string {
  switch (status) {
    case 'syncing':
      return 'Đang lưu…'
    case 'error':
      // Nói rõ bài KHÔNG mất — đáp án vẫn ở localStorage và snapshot sau đẩy bù.
      return 'Mất kết nối — bài vẫn được giữ trên máy'
    case 'invalid':
      return 'Lượt thi không còn hợp lệ'
    case 'submitted':
      // Nói thẳng phần làm thêm KHÔNG được lưu. Đây là trường hợp lượt thi đã chốt
      // ở nơi khác (cron chấm bài quá hạn, hoặc nộp từ máy khác) — im lặng ở đây là
      // để học sinh làm tiếp một bài không ai nhận.
      return 'Bài đã được nộp — thao tác thêm không được lưu'
    case 'idle':
      return lastSyncedAt
        ? `Đã lưu ${lastSyncedAt.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`
        : 'Chưa lưu lên máy chủ'
  }
}

/**
 * Thông báo cho screen reader — chỉ đổi khi VƯỢT MỐC, không đổi mỗi giây.
 *
 * Bản trước đặt `aria-live="polite"` lên chính ô đồng hồ và bật nó khi vào vùng
 * cảnh báo. Nội dung ô đó đổi MỖI GIÂY, nên screen reader đọc lại ~300 lần trong 5
 * phút cuối — đúng lúc học sinh cần tập trung nhất. Comment nói "chỉ thông báo khi
 * vào vùng cảnh báo", code thì làm khác.
 *
 * Trả về cùng một chuỗi giữa hai mốc → React render lại nhưng text không đổi → không
 * có thông báo mới.
 */
function milestoneAnnouncement(secondsRemaining: number | null): string {
  if (secondsRemaining === null) return ''
  if (secondsRemaining <= 60) return 'Còn dưới một phút.'
  if (secondsRemaining <= 300) return 'Còn dưới năm phút.'
  if (secondsRemaining <= COUNTDOWN_WARNING_SECONDS) return 'Sắp hết giờ.'
  return ''
}

export function ExamHeader({
  title,
  secondsRemaining,
  syncStatus,
  lastSyncedAt,
  storageAvailable,
  answeredCount,
  totalCount,
  onSubmit,
  submitting,
}: Props) {
  const warning = secondsRemaining !== null && secondsRemaining <= COUNTDOWN_WARNING_SECONDS

  return (
    <header className="bg-background/95 border-border sticky top-0 z-10 border-b backdrop-blur">
      <div className="mx-auto flex max-w-[90vw] flex-wrap items-center gap-x-4 gap-y-2 p-3 sm:p-4">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{title}</p>
          <p
            className={cn(
              'text-xs',
              syncStatus === 'idle' || syncStatus === 'syncing'
                ? 'text-muted-foreground'
                : 'text-destructive',
            )}
          >
            {syncLabel(syncStatus, lastSyncedAt)}
          </p>
        </div>

        <div className="text-right">
          <p
            className={cn(
              'font-mono text-xl font-semibold tabular-nums sm:text-2xl',
              warning && 'text-destructive',
            )}
            // KHÔNG có aria-live: nội dung đổi mỗi giây. Thông báo theo mốc nằm ở
            // vùng `sr-only` bên dưới.
            //
            // Cũng KHÔNG `aria-hidden`: học sinh dùng screen reader vẫn phải ĐỌC ĐƯỢC
            // đồng hồ khi họ chủ động điều hướng tới. Không thông báo tự động ≠ ẩn đi.
          >
            {secondsRemaining === null ? '--:--' : formatCountdown(secondsRemaining)}
          </p>
          <p className="text-muted-foreground text-xs">
            {answeredCount}/{totalCount} câu
          </p>
          {/* Đồng hồ cho screen reader: đọc theo MỐC, không theo từng giây. */}
          <p className="sr-only" aria-live="polite">
            {milestoneAnnouncement(secondsRemaining)}
          </p>
        </div>

        <button
          type="button"
          onClick={onSubmit}
          disabled={submitting}
          className={cn(
            'bg-primary text-primary-foreground rounded-lg px-4 py-2 text-sm font-semibold',
            'hover:bg-primary/90 focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none',
            'disabled:opacity-50',
          )}
        >
          {submitting ? 'Đang nộp…' : 'Nộp bài'}
        </button>
      </div>

      {/*
        localStorage không dùng được (chế độ riêng tư / quota đầy) là tình huống
        học sinh PHẢI biết: F5 sẽ mất phần chưa kịp snapshot. Nhịp sync đã tự siết
        xuống 30s, nhưng vẫn phải nói ra.
      */}
      {!storageAvailable && (
        <p className="bg-destructive/10 text-destructive px-4 py-2 text-center text-xs">
          Trình duyệt đang chặn bộ nhớ tạm (chế độ riêng tư?). Bài vẫn được gửi lên máy chủ
          mỗi 30 giây, nhưng <strong>đừng tải lại trang</strong> nếu không cần thiết.
        </p>
      )}
    </header>
  )
}
