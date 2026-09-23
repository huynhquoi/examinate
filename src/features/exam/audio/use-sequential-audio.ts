/**
 * Phát các đoạn audio như MỘT dòng liền. CLAUDE.md §6.
 *
 * Một file mỗi group Listening (54 đoạn với đề đầy đủ) — xem `listening-timeline.ts`.
 *
 * ─── HAI ELEMENT, KHÔNG PHẢI MỘT ────────────────────────────────────────────
 *
 * Đổi `src` trên một element rồi `play()` thì browser phải mở kết nối, buffer lại
 * từ đầu — khe hở nghe rõ giữa các đoạn. Với 54 đoạn thì khe hở đó xuất hiện 54 lần.
 * Hai element luân phiên: đang phát A thì B đã preload xong đoạn kế tiếp, `ended` chỉ
 * là một lệnh `play()` trên thứ đã sẵn sàng.
 *
 * ─── NEO WALL-CLOCK NGOÀI, KHÔNG NEO PLAYBACK ───────────────────────────────
 *
 * Vị trí đúng do `offsetAt()` quyết định (tham số truyền vào), không phải do
 * `currentTime` tích luỹ. Nghĩa là: reload, chuyển tab, iOS Safari tự pause — tất cả
 * đều resume đúng chỗ theo mốc mà `offsetAt` neo vào, không phát lại đoạn đã qua.
 *
 * Hook này KHÔNG tự định nghĩa mốc đó — caller quyết (§6, "Luyện tập tái dùng
 * `useSequentialAudio`, offset CLIENT": `useListeningPlayback` neo vào
 * `Date.now() - startedAtMs`, không phải đồng hồ server, nên không có khái niệm bù
 * giờ mạng nghẽn).
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { mediaUrl } from '../exam-api'
import { inPlayOrder, positionAt, totalDuration, type AudioSegment } from './listening-timeline'

/** Lệch quá ngưỡng này so với vị trí mong đợi → coi là tua, kéo về. */
const SEEK_TOLERANCE_SECONDS = 1.5

export type SequentialAudioApi = {
  /** Part TOEIC đang phát. `null` = chưa bắt đầu hoặc đã hết audio. */
  currentPart: number | null
  /**
   * `question_groups.id` của đoạn đang phát. `null` = chưa bắt đầu / đã hết.
   *
   * Đây là thứ UI dùng để hiện ĐÚNG nhóm câu đang được đọc — lý do chính của việc đổi
   * sang một-file-mỗi-group.
   */
  currentGroupId: string | null
  /** Đã phát hết mọi đoạn → caller chuyển sang Reading. */
  finished: boolean
  /** Gắn vào 2 `<audio>` trong JSX. */
  refs: [React.RefObject<HTMLAudioElement>, React.RefObject<HTMLAudioElement>]
  /** Gọi TỪ user gesture (nút Bắt đầu) — autoplay policy đòi vậy. */
  start: () => Promise<void>
}

/**
 * @param segments các đoạn kèm duration; thứ tự phát tự sắp lại theo (part, order)
 * @param offsetAt hàm trả offset ĐÚNG hiện tại trong dòng audio (giây) — mốc neo do
 *                 CALLER quyết định (`useListeningPlayback` neo vào
 *                 `Date.now() - startedAtMs`). Là hàm chứ không phải số: nó thay đổi
 *                 mỗi giây, và hook cần đọc giá trị mới nhất từ trong listener mà
 *                 không phải gắn lại listener.
 */
export function useSequentialAudio(
  segments: AudioSegment[],
  offsetAt: () => number,
): SequentialAudioApi {
  const ordered = inPlayOrder(segments)
  const total = totalDuration(ordered)

  const a = useRef<HTMLAudioElement>(null)
  const b = useRef<HTMLAudioElement>(null)
  /** Element đang phát: 0 = a, 1 = b. */
  const activeRef = useRef<0 | 1>(0)
  const [current, setCurrent] = useState<{ part: number; groupId: string } | null>(null)
  const [finished, setFinished] = useState(false)

  const offsetRef = useRef(offsetAt)
  offsetRef.current = offsetAt

  const elements = useCallback(
    () => [a.current, b.current] as const,
    [],
  )

  /** Nạp `index` vào element `slot` và seek tới `offsetInSegment`. */
  const load = useCallback(
    (slot: 0 | 1, index: number, offsetInSegment: number) => {
      const el = elements()[slot]
      const segment = ordered[index]
      if (!el || !segment) return
      const src = mediaUrl(segment.path)
      // Chỉ set `src` khi khác — set lại cùng URL là buffer lại từ đầu.
      const changed = el.src !== src
      if (changed) el.src = src

      /**
       * Seek phải chờ metadata.
       *
       * Ngay sau khi gán `src`, `readyState` là HAVE_NOTHING và element chưa biết độ dài
       * — gán `currentTime` lúc đó bị bỏ qua, rồi khi metadata về nó đặt lại về 0. Hậu
       * quả: resume giữa một đoạn thì đoạn đó phát LẠI TỪ ĐẦU (watchdog kéo về sau đó,
       * nhưng học sinh đã nghe lặp mấy giây).
       */
      if (offsetInSegment <= 0) return
      if (el.readyState >= 1) {
        el.currentTime = offsetInSegment
      } else {
        el.addEventListener(
          'loadedmetadata',
          () => {
            el.currentTime = offsetInSegment
          },
          { once: true },
        )
      }
    },
    [elements, ordered],
  )

  /** Nạp trước đoạn kế tiếp vào element rảnh, để `ended` không phải chờ mạng. */
  const preloadNext = useCallback(
    (index: number) => {
      const next = index + 1
      if (next >= ordered.length) return
      const idle: 0 | 1 = activeRef.current === 0 ? 1 : 0
      load(idle, next, 0)
    },
    [load, ordered.length],
  )

  /**
   * Bắt đầu / TIẾP TỤC phát từ vị trí server đang tính.
   *
   * Gọi lại được bao nhiêu lần cũng được — vị trí luôn lấy từ offset server, nên gọi lại
   * không phát lặp. Đó là điều kiện để có nút "Nghe tiếp" khi autoplay chặn.
   */
  const start = useCallback(async () => {
    const pos = positionAt(ordered, offsetRef.current())
    if (pos === null) {
      setFinished(true)
      return
    }
    activeRef.current = 0
    load(0, pos.index, pos.offsetInSegment)
    setCurrent({ part: ordered[pos.index].part, groupId: ordered[pos.index].groupId })
    preloadNext(pos.index)
    // `await` để lỗi autoplay nổi lên caller thay vì thành unhandled rejection.
    await elements()[0]?.play()
  }, [elements, load, ordered, preloadNext])

  // ── `ended` → swap sang element đã preload ────────────────────────────────
  useEffect(() => {
    const [ea, eb] = elements()
    if (!ea || !eb) return

    const onEnded = () => {
      // Tính từ offset SERVER, không phải "đoạn hiện tại + 1": nếu tab bị treo lâu thì
      // có thể đã trôi qua vài đoạn, và cộng dồn sẽ phát sai đoạn.
      const pos = positionAt(ordered, offsetRef.current())
      if (pos === null) {
        setFinished(true)
        setCurrent(null)
        return
      }
      const nextSlot: 0 | 1 = activeRef.current === 0 ? 1 : 0
      activeRef.current = nextSlot
      load(nextSlot, pos.index, pos.offsetInSegment)
      setCurrent({ part: ordered[pos.index].part, groupId: ordered[pos.index].groupId })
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
    if (current === null || finished) return

    const id = window.setInterval(() => {
      const pos = positionAt(ordered, offsetRef.current())
      if (pos === null) return
      const el = elements()[activeRef.current]
      if (!el || el.paused) return
      // Chỉ sửa khi vẫn đang ở đúng ĐOẠN — sai đoạn là việc của `onEnded`. So theo
      // `groupId`, không theo `part`: 25 đoạn Part 2 đều cùng part.
      if (ordered[pos.index].groupId !== current.groupId) return
      if (Math.abs(el.currentTime - pos.offsetInSegment) > SEEK_TOLERANCE_SECONDS) {
        el.currentTime = pos.offsetInSegment
      }
    }, 1000)

    return () => window.clearInterval(id)
  }, [current, elements, finished, ordered])

  // Offset vượt tổng độ dài (ví dụ mở lại sau khi audio đã hết) → không có gì để phát.
  useEffect(() => {
    if (total > 0 && offsetRef.current() >= total) setFinished(true)
  }, [total])

  return {
    currentPart: current?.part ?? null,
    currentGroupId: current?.groupId ?? null,
    finished,
    refs: [a, b],
    start,
  }
}
