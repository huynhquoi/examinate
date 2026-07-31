/**
 * Năm trigger đẩy snapshot lên server. CLAUDE.md §7.
 *
 *   | Trigger                      | Vai trò                                  |
 *   |------------------------------|------------------------------------------|
 *   | mỗi 120s                     | LỚP CHÍNH — không phụ thuộc sự kiện nào  |
 *   | chuyển section               | Listening → Reading                      |
 *   | `visibilitychange` → hidden  | học sinh chuyển tab                      |
 *   | `beforeunload`               | đóng tab chủ động                        |
 *   | submit                       | lần cuối                                 |
 *
 * ─── NHỊP 120s LÀ LỚP CHÍNH, KHÔNG PHẢI BONUS ───────────────────────────────
 *
 * `beforeunload` KHÔNG đáng tin: browser crash, bị OOM-kill, mất điện, hoặc iOS
 * Safari giết tab nền — không trường hợp nào bắn sự kiện. Bốn trigger sự kiện chỉ
 * làm hẹp cửa sổ mất bài; cái BẢO ĐẢM mất tối đa 2 phút là nhịp nền.
 *
 * Đừng thay nhịp này bằng "sync mỗi lần chọn đáp án": 200 câu × 30 học sinh là
 * 6000 invocation/buổi thay vì 1800, và mỗi lần mạng chớp là một lần học sinh thấy
 * spinner giữa bài.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AttemptFinalizedError,
  InvalidTokenError,
  syncAnswers,
  syncAnswersBeacon,
  syncAnswersKeepalive,
} from './exam-api'
import type { AnswerStoreApi } from './use-answer-store'

export const SYNC_INTERVAL_MS = 120_000

/**
 * Nhịp gấp khi localStorage không dùng được.
 *
 * Bình thường mất snapshot chỉ mất 2 phút vì localStorage giữ phần còn lại. Không
 * có localStorage thì server là bản lưu DUY NHẤT — 2 phút trở thành 2 phút mất
 * thật, nên siết lại còn 30s.
 */
export const SYNC_INTERVAL_NO_STORAGE_MS = 30_000

export type SyncStatus =
  | 'idle'
  | 'syncing'
  /** Mạng lỗi — sẽ thử lại ở nhịp sau, bài vẫn nằm trong localStorage. */
  | 'error'
  /** Token chết. TERMINAL — không thử lại. */
  | 'invalid'
  /** Lượt thi đã chốt ở nơi khác, snapshot bị server bỏ. TERMINAL. */
  | 'submitted'

/** Hai trạng thái mà thử lại chỉ tốn request: server sẽ trả y như vậy mãi. */
const isTerminal = (s: SyncStatus) => s === 'invalid' || s === 'submitted'

/**
 * Kết quả một lần đẩy. KHÔNG dùng boolean.
 *
 * Bản trước trả `boolean`, và `false` gộp ba chuyện khác nhau: "đang có request
 * khác bay", "token chết", "mạng lỗi". Caller không phân biệt được nên buộc phải
 * hiện cùng một thông điệp cho cả ba — trong đó có trường hợp chẳng có gì sai.
 *
 * CỐ Ý không có `'busy'`: gặp request đang bay thì `flush` CHỜ nó xong rồi tính
 * lại, chứ không trả về một mã mà caller phải tự biết cách thử lại.
 */
export type FlushResult =
  /** Server đã có bản mới nhất (kể cả khi không cần gửi gì). */
  | 'synced'
  /** Mạng lỗi — bài vẫn trong localStorage, nhịp sau đẩy bù. */
  | 'failed'
  /** Token chết. TERMINAL. */
  | 'invalid'
  /** Lượt thi đã chốt ở nơi khác. TERMINAL. */
  | 'submitted'

export type AnswerSyncApi = {
  /** Đẩy nếu có gì thay đổi; chờ request đang bay nếu có. */
  flush: () => Promise<FlushResult>
  /** Để hiển thị. Đổi nhiều nhất mỗi 120s nên re-render theo nó là rẻ. */
  status: SyncStatus
  lastSyncedAt: Date | null
}

/** Trạng thái cuối → mã trả về tương ứng. */
const terminalResult = (s: SyncStatus): FlushResult =>
  s === 'submitted' ? 'submitted' : 'invalid'

export function useAnswerSync(token: string, store: AnswerStoreApi): AnswerSyncApi {
  /**
   * Ref VÀ state cho cùng một giá trị — không phải trùng lặp vô ý.
   *
   * Ref là bản `flush` đọc/ghi được từ trong listener đã gắn (closure của render
   * đầu không thấy state mới). State là bản UI vẽ theo. Ghi cả hai, đọc tuỳ chỗ.
   */
  const statusRef = useRef<SyncStatus>('idle')
  const [status, setStatus] = useState<SyncStatus>('idle')
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null)
  /**
   * Request đang bay, giữ dưới dạng PROMISE (không phải boolean).
   *
   * Giữ promise để lần `flush` kế tiếp CHỜ ĐƯỢC nó thay vì bỏ cuộc. Nhịp 120s
   * trùng `visibilitychange` là chuyện thường; bản cũ trả `false` trong tình huống
   * đó, và caller không có cách nào biết "chẳng có gì sai, chỉ là chưa xong".
   */
  const inFlightRef = useRef<Promise<FlushResult> | null>(null)

  // Store thay đổi mỗi render; listener gắn một lần. Ref để listener luôn thấy
  // bản mới nhất mà không phải tháo/gắn lại.
  const storeRef = useRef(store)
  storeRef.current = store

  const flush = useCallback(async (): Promise<FlushResult> => {
    // Trạng thái cuối thì server sẽ trả y như vậy mãi — thử lại chỉ tốn request.
    if (isTerminal(statusRef.current)) return terminalResult(statusRef.current)

    // Có request đang bay → CHỜ nó, đừng bỏ cuộc. `catch` rỗng vì lỗi của nó đã
    // được chính nó ghi vào `statusRef`; ta chỉ cần biết nó đã xong.
    const pending = inFlightRef.current
    if (pending) await pending.catch(() => undefined)

    // Sau khi chờ, tình hình có thể đã khác: nó vừa đẩy hộ ta, hoặc vừa phát hiện
    // lượt thi đã chốt.
    if (isTerminal(statusRef.current)) return terminalResult(statusRef.current)

    const s = storeRef.current
    if (!s.isDirty()) return 'synced'

    // Chụp map TRƯỚC khi gửi. Học sinh chọn thêm câu trong lúc request bay thì
    // `markSynced` phải nhận đúng map đã gửi, không phải map hiện tại.
    const payload = s.snapshot()

    const attempt = (async (): Promise<FlushResult> => {
      statusRef.current = 'syncing'
      setStatus('syncing')
      try {
        await syncAnswers(token, payload)
        s.markSynced(payload)
        statusRef.current = 'idle'
        setStatus('idle')
        setLastSyncedAt(new Date())
        return 'synced'
      } catch (err) {
        /**
         * CỐ Ý KHÔNG gọi `markSynced` ở nhánh này — kể cả với `AttemptFinalizedError`,
         * nơi server trả HTTP 200.
         *
         * `markSynced` tắt cờ dirty và làm header hiện "Đã lưu". Gọi nó khi server đã
         * BỎ snapshot là mất bài âm thầm kèm một dòng UI nói dối. Xem
         * `AttemptFinalizedError` trong `exam-api.ts`.
         */
        const next: SyncStatus =
          err instanceof AttemptFinalizedError
            ? 'submitted'
            : err instanceof InvalidTokenError
              ? 'invalid'
              : 'error'
        statusRef.current = next
        setStatus(next)
        // Mất mạng KHÔNG chặn học sinh chọn tiếp: đáp án vẫn vào localStorage, và vì
        // ta gửi cả map nên nhịp kế tiếp đẩy bù trọn phần đã bỏ lỡ.
        return next === 'error' ? 'failed' : next
      }
    })()

    inFlightRef.current = attempt
    try {
      return await attempt
    } finally {
      // Chỉ xoá nếu vẫn là promise của MÌNH — tránh xoá cái của lần sau.
      if (inFlightRef.current === attempt) inFlightRef.current = null
    }
  }, [token])

  // ── Nhịp nền ──────────────────────────────────────────────────────────────
  useEffect(() => {
    // Dừng hẳn đồng hồ khi đã vào trạng thái cuối, chứ không chỉ để `flush` trả
    // sớm: bằng không nó vẫn tick mỗi 120s tới hết phiên mà chắc chắn không làm gì.
    if (isTerminal(status)) return
    const period = store.storageAvailable ? SYNC_INTERVAL_MS : SYNC_INTERVAL_NO_STORAGE_MS
    const id = window.setInterval(() => void flush(), period)
    return () => window.clearInterval(id)
  }, [flush, status, store.storageAvailable])

  // ── visibilitychange + beforeunload + pagehide ────────────────────────────
  useEffect(() => {


    const onVisibility = () => {
      // Chỉ khi ẩn đi. Quay lại tab không có gì mới để đẩy.
      if (document.visibilityState === 'hidden') void flush()
    }

    /**
     * Đường cứu bài lúc trang chết. Dùng `sendBeacon` — `fetch` thường bị huỷ khi
     * tài liệu đang bị tháo.
     *
     * KHÔNG `await` được ở đây và cũng không cần: beacon được bảo đảm gửi tiếp sau
     * khi trang biến mất.
     */
    /**
     * Bắn MỘT LẦN cho mỗi lần trang chết.
     *
     * `isDirty()` KHÔNG chặn được phát thứ hai: beacon không có tín hiệu hoàn tất
     * nên `onUnload` không bao giờ gọi `markSynced`, cờ dirty vẫn bật. Cần cờ
     * riêng. Bắn hai lần vốn vô hại (`sync-answers` idempotent) — chặn chỉ để đỡ
     * một request.
     */
    let beaconSent = false
    const onUnload = () => {
      if (beaconSent || isTerminal(statusRef.current)) return
      const s = storeRef.current
      if (!s.isDirty()) return
      beaconSent = true
      const snapshot = s.snapshot()
      const sent = syncAnswersBeacon(token, snapshot)
      // Beacon bị từ chối (quá hạn mức) → thử `fetch keepalive` như lớp cuối.
      if (!sent) syncAnswersKeepalive(token, snapshot)
    }

    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('beforeunload', onUnload)
    /**
     * `pagehide` NGOÀI `beforeunload`: iOS Safari thường KHÔNG bắn
     * `beforeunload` (nó đưa trang vào back-forward cache thay vì tháo).
     * `pagehide` thì bắn. Học sinh thi tại nhà, có em dùng iPad.
     */
    window.addEventListener('pagehide', onUnload)

    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('beforeunload', onUnload)
      window.removeEventListener('pagehide', onUnload)
    }
  }, [flush, token])

  return { flush, status, lastSyncedAt }
}
