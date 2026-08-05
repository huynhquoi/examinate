/**
 * Phần mở đầu bài nghe: chỉnh âm lượng → directions → bắt đầu làm bài.
 *
 * ─── ĐỒNG HỒ CHƯA CHẠY Ở MÀN HÌNH NÀY ──────────────────────────────────────
 *
 * `listening_started_at` chỉ được đóng dấu ở `start-listening`, tức khi bấm nút CUỐI.
 * Mọi thứ ở đây nằm trước mốc đó, nên học sinh ngồi bao lâu cũng không mất giây nào —
 * và F5 giữa chừng chỉ đưa về màn hình đầu, không mất gì.
 *
 * Đừng thêm bất kỳ lời gọi `start-listening` nào vào file này.
 *
 * ─── NÚT CUỐI LUÔN BẤM ĐƯỢC ────────────────────────────────────────────────
 *
 * KHÔNG chờ `ended` của directions. File hỏng, mạng đứt, hay trình duyệt từ chối
 * `play()` đều là chuyện có thật — chờ một sự kiện có thể không bao giờ tới nghĩa là
 * học sinh KẸT, không vào thi được, giữa buổi thi. Ép nghe không đáng đổi lấy rủi ro
 * đó; đồng hồ chưa chạy nên bấm sớm cũng chẳng lợi gì.
 *
 * ─── ÂM LƯỢNG NGHE LẠI THOẢI MÁI, DIRECTIONS MỘT LƯỢT ──────────────────────
 *
 * Chỉnh âm lượng mà chỉ nghe được một lần thì không kịp chỉnh — đó là toàn bộ mục
 * đích của đoạn đó.
 */
import { useEffect, useRef, useState } from 'react'
import { mediaUrl } from '../exam-api'
import { cn } from '@/lib/utils'

const BTN =
  'w-full rounded-lg px-4 py-3 text-sm font-semibold ' +
  'focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none'

type Props = {
  step: 'volume' | 'directions'
  path: string
  starting: boolean
  error: string | null
  /** Nhãn nút đi tiếp — khác nhau ở hai bước, nên caller quyết. */
  nextLabel: string
  onNext: () => void
}

export function ListeningIntro({ step, path, starting, error, nextLabel, onNext }: Props) {
  const ref = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [blocked, setBlocked] = useState(false)

  // Tự phát khi vào bước: cú bấm ở màn hình trước là user gesture, `play()` hợp lệ.
  // Bị từ chối thì hiện nút phát tay — không im lặng, không kẹt.
  useEffect(() => {
    const el = ref.current
    if (!el) return
    void el
      .play()
      .then(() => setBlocked(false))
      .catch(() => setBlocked(true))
  }, [path])

  const replay = () => {
    const el = ref.current
    if (!el) return
    el.currentTime = 0
    void el
      .play()
      .then(() => setBlocked(false))
      .catch(() => setBlocked(true))
  }

  const isVolume = step === 'volume'

  return (
    <div className="flex min-h-svh items-center justify-center p-6">
      <div className="border-border bg-card w-full max-w-lg space-y-5 rounded-xl border p-6">
        <div className="space-y-1">
          <p className="text-muted-foreground text-xs tracking-wide uppercase">
            {isVolume ? 'Bước 1 — Chỉnh âm lượng' : 'Bước 2 — Hướng dẫn'}
          </p>
          <h1 className="text-xl font-semibold">
            {isVolume ? 'Nghe thử và chỉnh âm lượng' : 'Đang phát phần hướng dẫn'}
          </h1>
        </div>

        <p className="text-muted-foreground text-sm">
          {isVolume
            ? 'Chỉnh âm lượng máy tới mức nghe rõ và thoải mái. Nghe lại bao nhiêu lần cũng được — đồng hồ chưa chạy.'
            : 'Nghe hết phần hướng dẫn rồi bấm nút bên dưới. Đồng hồ 45 phút bắt đầu chạy NGAY khi bấm.'}
        </p>

        <audio
          ref={ref}
          src={mediaUrl(path)}
          preload="auto"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
          hidden
        />

        {/* Trạng thái bằng CHỮ, không chỉ bằng nút — học sinh phải biết nó đang chạy hay không. */}
        <p className="text-muted-foreground text-xs">
          {blocked
            ? 'Trình duyệt chặn tự phát — bấm "Nghe lại" để phát.'
            : playing
              ? 'Đang phát…'
              : 'Đã phát xong.'}
        </p>

        {/* Directions cũng cho nghe lại: nếu trình duyệt chặn tự phát thì đây là lối ra duy nhất. */}
        <button
          type="button"
          onClick={replay}
          className={cn(BTN, 'border-border hover:bg-accent border bg-transparent')}
        >
          {isVolume ? 'Nghe lại' : 'Phát lại hướng dẫn'}
        </button>

        {error !== null && (
          <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">{error}</p>
        )}

        <button
          type="button"
          onClick={onNext}
          disabled={starting}
          className={cn(
            BTN,
            'bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50',
          )}
        >
          {starting ? 'Đang bắt đầu…' : nextLabel}
        </button>
      </div>
    </div>
  )
}
