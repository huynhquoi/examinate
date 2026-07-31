/**
 * State đáp án + localStorage. Nguồn sự thật của bài làm (CLAUDE.md §7).
 *
 * Ghi ĐỒNG BỘ ngay trong handler, KHÔNG debounce. Debounce ở đây là đánh cược
 * rằng học sinh không đóng tab trong 300ms tới — và tab đóng đúng lúc đó thì mất
 * câu vừa chọn. Ghi localStorage tốn micro-giây; không có gì để tiết kiệm.
 */
import { useCallback, useRef, useState } from 'react'
import {
  type AnswerMap,
  type AnswerOption,
  answersEqual,
  clearStoredAnswers,
  mergeAnswers,
  readStoredAnswers,
  writeStoredAnswers,
} from './answer-storage'

/**
 * Lấy `localStorage` mà không nổ. `null` = không dùng được.
 *
 * Chính CÁI ACCESSOR `window.localStorage` có thể ném `SecurityError` — không phải
 * chỉ `getItem`/`setItem`. Xảy ra khi cookie bị chặn hoàn toàn bằng policy, hoặc trên
 * trình duyệt bị quản lý khoá chặt. `answer-storage.ts` đã bọc try/catch cho từng
 * THAO TÁC, nhưng đọc thuộc tính này lại nằm trong thân render — ném ở đây là cả cây
 * React unmount thành trang trắng.
 *
 * Thà degrade sang state trong RAM + nhịp sync 30s (đúng như file này hứa) còn hơn
 * làm học sinh mất màn hình làm bài.
 *
 * Ở file này chứ KHÔNG ở `answer-storage.ts`: file đó là hàm thuần, được compile cả
 * bằng tsconfig của `scripts/` (Node, không có lib DOM) để test bằng `tsx`. Đưa
 * `window` vào đó là vỡ typecheck của suite.
 */
export function safeLocalStorage(): Storage | null {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage
  } catch {
    return null
  }
}

export type AnswerStoreApi = {
  answers: AnswerMap
  /** Chọn đáp án. Ghi localStorage đồng bộ trước khi trả về. */
  select: (questionId: string, option: AnswerOption) => void
  /** Có thay đổi chưa đẩy lên server. */
  isDirty: () => boolean
  /** Ảnh chụp hiện tại, đọc được từ trong event handler mà không lệ thuộc closure. */
  snapshot: () => AnswerMap
  /** Đánh dấu đã đẩy thành công lên server. */
  markSynced: (synced: AnswerMap) => void
  /** Dọn sau khi nộp thành công. */
  clear: () => void
  /**
   * `false` = localStorage không dùng được (chế độ riêng tư, quota đầy, policy).
   * Bài vẫn làm được nhưng chỉ nằm trong RAM → `use-answer-sync` tăng nhịp và UI
   * phải cảnh báo học sinh.
   */
  storageAvailable: boolean
}

export function useAnswerStore(attemptId: string, savedAnswers: AnswerMap): AnswerStoreApi {
  // `useState` để giữ nguyên một handle suốt phiên — đọc lại mỗi render là vô ích.
  const [storage] = useState(safeLocalStorage)

  /**
   * Khởi tạo MỘT LẦN bằng `useState(fn)`.
   *
   * Gộp trong `useEffect` thì lần render đầu hiện ra bài trống rồi mới nhảy sang
   * bài đã lưu — học sinh F5 sẽ thấy một nhịp "mất hết đáp án". Tính ngay trong
   * initializer thì frame đầu tiên đã đúng.
   *
   * LOCAL THẮNG: xem `mergeAnswers`.
   */
  const [answers, setAnswers] = useState<AnswerMap>(() => {
    const local = storage ? readStoredAnswers(storage, attemptId) : {}
    return mergeAnswers(local, savedAnswers)
  })

  /**
   * Bản đã ở trên server. So với bản hiện tại để biết `dirty`.
   *
   * Khởi tạo bằng `savedAnswers` chứ không bằng `{}`: nếu local trùng khớp server
   * hoàn toàn (mở lại tab, chưa chọn thêm gì) thì không có gì phải đẩy.
   */
  const syncedRef = useRef<AnswerMap>(savedAnswers)

  /**
   * Gương của `answers` dưới dạng ref.
   *
   * `beforeunload` và `visibilitychange` đọc đáp án từ trong listener. Listener
   * gắn một lần (không muốn tháo/gắn lại mỗi lần chọn đáp án) nên nó bắt closure
   * của render đầu → đọc `answers` ở đó sẽ luôn ra map RỖNG. Ref là bản luôn mới.
   */
  const answersRef = useRef<AnswerMap>(answers)

  const [storageAvailable, setStorageAvailable] = useState(storage !== null)

  const select = useCallback(
    (questionId: string, option: AnswerOption) => {
      // Tính map mới ngoài setState để ghi storage được ngay, không đợi re-render.
      const next: AnswerMap = { ...answersRef.current, [questionId]: option }
      answersRef.current = next
      setAnswers(next)

      if (storage) {
        const ok = writeStoredAnswers(storage, attemptId, next)
        // Chỉ hạ cờ, không bao giờ nâng lại: storage vừa hỏng một lần thì đừng
        // để một lần ghi may mắn sau đó ru ngủ học sinh.
        if (!ok) setStorageAvailable(false)
      }
    },
    [attemptId, storage],
  )

  const isDirty = useCallback(() => !answersEqual(answersRef.current, syncedRef.current), [])

  const snapshot = useCallback(() => answersRef.current, [])

  const markSynced = useCallback((synced: AnswerMap) => {
    // Chụp lại chính map ĐÃ GỬI, không phải map hiện tại: học sinh có thể đã chọn
    // thêm câu trong lúc request bay. Ghi map hiện tại vào đây là mất những câu đó
    // khỏi lần sync sau.
    syncedRef.current = synced
  }, [])

  const clear = useCallback(() => {
    if (storage) clearStoredAnswers(storage, attemptId)
    answersRef.current = {}
    syncedRef.current = {}
    setAnswers({})
  }, [attemptId, storage])

  return { answers, select, isDirty, snapshot, markSynced, clear, storageAvailable }
}
