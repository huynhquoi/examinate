/**
 * Thanh trên cùng của phần Nghe.
 *
 * Khác `ExamHeader` của phần Đọc ở hai chỗ, và đó là lý do nó là component riêng
 * chứ không phải thêm prop vào cái cũ:
 *   · hiện PART đang phát (học sinh cần biết mình đang ở đâu trong 45 phút)
 *   · KHÔNG có nút nộp bài — hết giờ Nghe thì tự sang phần Đọc (§6)
 */
import { cn } from '@/lib/utils'
import { COUNTDOWN_WARNING_SECONDS, formatCountdown } from '../timer-math'
import type { SyncStatus } from '../use-answer-sync'

type Props = {
  title: string
  currentPart: number | null
  secondsRemaining: number | null
  syncStatus: SyncStatus
  lastSyncedAt: Date | null
  storageAvailable: boolean
  answeredCount: number
  totalCount: number
  audioError: boolean
}

function syncLabel(status: SyncStatus, lastSyncedAt: Date | null): string {
  switch (status) {
    case 'syncing':
      return 'Đang lưu…'
    case 'error':
      return 'Mất kết nối — bài vẫn được giữ trên máy'
    case 'invalid':
      return 'Lượt thi không còn hợp lệ'
    case 'submitted':
      return 'Bài đã được nộp'
    case 'idle':
      return lastSyncedAt
        ? `Đã lưu ${lastSyncedAt.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`
        : 'Chưa lưu lên máy chủ'
  }
}

export function ListeningHeader({
  title,
  currentPart,
  secondsRemaining,
  syncStatus,
  lastSyncedAt,
  storageAvailable,
  answeredCount,
  totalCount,
  audioError,
}: Props) {
  const warning = secondsRemaining !== null && secondsRemaining <= COUNTDOWN_WARNING_SECONDS

  return (
    <header className="bg-background/95 border-border sticky top-0 z-10 border-b backdrop-blur">
      <div className="mx-auto flex max-w-[90vw] flex-wrap items-center gap-x-4 gap-y-2 p-3 sm:p-4">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">
            {title}
            {currentPart !== null && (
              <span className="bg-primary/10 text-primary ml-2 rounded px-2 py-0.5 text-xs font-semibold">
                Part {currentPart}
              </span>
            )}
          </p>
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
            aria-live={warning ? 'polite' : 'off'}
          >
            {secondsRemaining === null ? '--:--' : formatCountdown(secondsRemaining)}
          </p>
          <p className="text-muted-foreground text-xs">
            {answeredCount}/{totalCount} câu
          </p>
        </div>
      </div>

      {/*
        CHỈ DẪN, KHÔNG PHẢI NÚT.
        Nguyên nhân thường gặp nhất là autoplay policy sau khi TẢI LẠI TRANG: user gesture
        nằm ở document trước. `listening-exam` đã bắt cú tương tác kế tiếp ở BẤT KỲ đâu để
        tự phát lại, nên ở đây chỉ cần nói cho học sinh biết phải làm gì — thêm một cái nút
        là thêm một thứ để đi tìm.
      */}
      {audioError && (
        <p className="bg-destructive/10 text-destructive px-4 py-2 text-center text-xs">
          Audio đang không phát — <strong>bấm vào đâu cũng được</strong> để nghe tiếp. Vẫn
          không được thì báo giáo viên ngay, đồng hồ vẫn đang chạy.
        </p>
      )}

      {!storageAvailable && (
        <p className="bg-destructive/10 text-destructive px-4 py-2 text-center text-xs">
          Trình duyệt đang chặn bộ nhớ tạm (chế độ riêng tư?). Bài vẫn được gửi lên máy chủ mỗi
          30 giây, nhưng <strong>đừng tải lại trang</strong> nếu không cần thiết.
        </p>
      )}
    </header>
  )
}
