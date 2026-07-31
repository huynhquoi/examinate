/**
 * Phát 4 file audio như MỘT dòng liền 45 phút. CLAUDE.md §6.
 *
 * ─── HAI ELEMENT, KHÔNG PHẢI MỘT ────────────────────────────────────────────
 *
 * Đổi `src` trên một element rồi `play()` thì browser phải mở kết nối, buffer lại
 * từ đầu — khe hở nghe rõ giữa các part. Hai element luân phiên: đang phát A thì B
 * đã preload xong part kế tiếp, `ended` chỉ là một lệnh `play()` trên thứ đã sẵn sàng.
 *
 * ─── NEO WALL-CLOCK, KHÔNG NEO PLAYBACK ─────────────────────────────────────
 *
 * Vị trí đúng do SERVER quyết định (`listeningOffsetSeconds`), không phải do
 * `currentTime` tích luỹ. Nghĩa là: reload, chuyển tab, iOS Safari tự pause — tất cả
 * đều resume đúng chỗ theo giờ server, không phát lại đoạn đã qua.
 *
 * Đánh đổi đã chấp nhận: mạng đói buffer làm audio đứng mà đồng hồ vẫn chạy → học
 * sinh mất giờ oan. Đó là lý do có `stall_credit_seconds` (§6) và
 * `use-stall-detector`.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { mediaUrl } from '../exam-api'
import { inPlayOrder, positionAt, totalDuration, type AudioPart } from './audio-part-map'

/** Lệch quá ngưỡng này so với vị trí mong đợi → coi là tua, kéo về. */
const SEEK_TOLERANCE_SECONDS = 1.5

export type SequentialAudioApi = {
  /** Part TOEIC đang phát. `null` = chưa bắt đầu hoặc đã hết audio. */
  currentPart: number | null
  /** Đã phát hết 4 file → caller chuyển sang Reading. */
  finished: boolean
  /** Gắn vào 2 `<audio>` trong JSX. */
  refs: [React.RefObject<HTMLAudioElement>, React.RefObject<HTMLAudioElement>]
  /** Gọi TỪ user gesture (nút Bắt đầu) — autoplay policy đòi vậy. */
  start: () => Promise<void>
}

/**
 * @param parts   4 file kèm duration, thứ tự phát tự sắp lại
 * @param offsetAt hàm trả offset ĐÚNG hiện tại theo giờ server (giây trong dòng 45').
 *                 Là hàm chứ không phải số: nó thay đổi mỗi giây, và hook cần đọc
 *                 giá trị mới nhất từ trong listener mà không phải gắn lại listener.
 */
export function useSequentialAudio(
  parts: AudioPart[],
  offsetAt: () => number,
): SequentialAudioApi {
  const ordered = inPlayOrder(parts)
  const total = totalDuration(ordered)

  const a = useRef<HTMLAudioElement>(null)
  const b = useRef<HTMLAudioElement>(null)
  /** Element đang phát: 0 = a, 1 = b. */
  const activeRef = useRef<0 | 1>(0)
  const [currentPart, setCurrentPart] = useState<number | null>(null)
  const [finished, setFinished] = useState(false)

  const offsetRef = useRef(offsetAt)
  offsetRef.current = offsetAt

  const elements = useCallback(
    () => [a.current, b.current] as const,
    [],
  )

  /** Nạp `index` vào element `slot` và seek tới `offsetInPart`. */
  const load = useCallback(
    (slot: 0 | 1, index: number, offsetInPart: number) => {
      const el = elements()[slot]
      const part = ordered[index]
      if (!el || !part) return
      const src = mediaUrl(part.path)
      // Chỉ set `src` khi khác — set lại cùng URL là buffer lại từ đầu.
      if (el.src !== src) el.src = src
      el.currentTime = offsetInPart
    },
    [elements, ordered],
  )

  /** Nạp trước part kế tiếp vào element rảnh, để `ended` không phải chờ mạng. */
  const preloadNext = useCallback(
    (index: number) => {
      const next = index + 1
      if (next >= ordered.length) return
      const idle: 0 | 1 = activeRef.current === 0 ? 1 : 0
      load(idle, next, 0)
    },
    [load, ordered.length],
  )

  const start = useCallback(async () => {
    const pos = positionAt(ordered, offsetRef.current())
    if (pos === null) {
      setFinished(true)
      return
    }
    activeRef.current = 0
    load(0, pos.index, pos.offsetInPart)
    setCurrentPart(ordered[pos.index].part)
    preloadNext(pos.index)
    // `await` để lỗi autoplay nổi lên caller thay vì thành unhandled rejection.
    await elements()[0]?.play()
  }, [elements, load, ordered, preloadNext])

  // ── `ended` → swap sang element đã preload ────────────────────────────────
  useEffect(() => {
    const [ea, eb] = elements()
    if (!ea || !eb) return

    const onEnded = () => {
      // Tính từ offset SERVER, không phải "part hiện tại + 1": nếu tab bị treo lâu
      // thì có thể đã trôi qua vài part, và cộng dồn sẽ phát sai part.
      const pos = positionAt(ordered, offsetRef.current())
      if (pos === null) {
        setFinished(true)
        setCurrentPart(null)
        return
      }
      const nextSlot: 0 | 1 = activeRef.current === 0 ? 1 : 0
      activeRef.current = nextSlot
      load(nextSlot, pos.index, pos.offsetInPart)
      setCurrentPart(ordered[pos.index].part)
      preloadNext(pos.index)
      void elements()[nextSlot]?.play()
    }

    ea.addEventListener('ended', onEnded)
    eb.addEventListener('ended', onEnded)
    return () => {
      ea.removeEventListener('ended', onEnded)
      eb.removeEventListener('ended', onEnded)
    }
  }, [elements, load, ordered, preloadNext])

  // ── Chặn tua ──────────────────────────────────────────────────────────────
  //
  // Native controls đã ẩn, nhưng DevTools đặt `currentTime = 0` được. Đối chiếu với
  // vị trí server tính; lệch quá ngưỡng thì kéo về.
  //
  // Ngưỡng 1.5s chứ không phải 0: `currentTime` vốn trôi nhẹ so với wall-clock
  // (buffer, độ chính xác của decoder). Ngưỡng 0 sẽ giật liên tục ngay cả khi
  // không ai tua.
  useEffect(() => {
    if (currentPart === null || finished) return

    const id = window.setInterval(() => {
      const pos = positionAt(ordered, offsetRef.current())
      if (pos === null) return
      const el = elements()[activeRef.current]
      if (!el || el.paused) return
      // Chỉ sửa khi vẫn đang ở đúng file — sai file là việc của `onEnded`.
      if (ordered[pos.index].part !== currentPart) return
      if (Math.abs(el.currentTime - pos.offsetInPart) > SEEK_TOLERANCE_SECONDS) {
        el.currentTime = pos.offsetInPart
      }
    }, 1000)

    return () => window.clearInterval(id)
  }, [currentPart, elements, finished, ordered])

  // Offset vượt tổng độ dài (ví dụ mở lại sau khi audio đã hết) → không có gì để phát.
  useEffect(() => {
    if (total > 0 && offsetRef.current() >= total) setFinished(true)
  }, [total])

  return { currentPart, finished, refs: [a, b], start }
}
