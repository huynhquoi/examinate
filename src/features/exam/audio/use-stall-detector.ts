/**
 * Đo thời gian audio ĐỨNG vì mạng, báo server để cộng bù giờ. CLAUDE.md §6.
 *
 * Audio neo wall-clock nên khi buffer đói, audio dừng mà đồng hồ vẫn chạy — học sinh
 * mất giờ oan mà không làm gì sai. Hook này là nửa client của phần bù đó; nửa server
 * là `report-stall` (nơi cap 180s được cưỡng chế — client không được tin).
 *
 * ─── HAI NGUỒN FALSE-POSITIVE PHẢI LỌC ──────────────────────────────────────
 *
 * 1. **Swap file giữa các part.** Element mới bắt đầu buffer → bắn `waiting` ngay,
 *    dù mạng hoàn toàn bình thường. Không lọc thì mỗi lần chuyển part là một lần
 *    "bù" khống, và 4 part = credit miễn phí.
 * 2. **Nghẽn cực ngắn.** `waiting` nảy lên vài trăm ms là chuyện thường của streaming.
 *    Báo từng cái vừa vô nghĩa vừa spam server.
 */
import { useCallback, useEffect, useRef } from 'react'
import { reportStall } from './listening-api'

/** Nghẽn ngắn hơn mốc này thì bỏ — nhiễu bình thường của streaming. */
const MIN_STALL_SECONDS = 1
/** Bỏ qua `waiting` trong khoảng này sau khi đổi file: đó là buffer khởi động. */
const SWAP_GRACE_MS = 800

export type StallDetectorApi = {
  /** Gọi ngay TRƯỚC khi đổi `src` để không tính buffer khởi động là nghẽn. */
  noteSwap: () => void
}

/**
 * @param token   token của lượt thi
 * @param els     hai `<audio>` element (chỉ một cái phát tại một thời điểm)
 * @param enabled tắt khi chưa bắt đầu / đã hết Listening
 * @param onCredit server trả credit mới + deadline mới → caller cập nhật đồng hồ
 */
export function useStallDetector(
  token: string,
  els: [React.RefObject<HTMLAudioElement>, React.RefObject<HTMLAudioElement>],
  enabled: boolean,
  onCredit?: (creditSeconds: number) => void,
): StallDetectorApi {
  /** Mốc bắt đầu nghẽn hiện tại. `null` = đang chạy bình thường. */
  const stalledAtRef = useRef<number | null>(null)
  const lastSwapRef = useRef(0)
  const onCreditRef = useRef(onCredit)
  onCreditRef.current = onCredit

  const noteSwap = useCallback(() => {
    lastSwapRef.current = Date.now()
    // Đang đo dở mà đổi file → bỏ phép đo đó, nó không còn đáng tin.
    stalledAtRef.current = null
  }, [])

  useEffect(() => {
    if (!enabled) return
    const [ea, eb] = [els[0].current, els[1].current]
    if (!ea || !eb) return

    const onWaiting = () => {
      if (Date.now() - lastSwapRef.current < SWAP_GRACE_MS) return
      // Đã đang đo thì giữ mốc đầu — `waiting` bắn nhiều lần trong một lần nghẽn.
      if (stalledAtRef.current === null) stalledAtRef.current = Date.now()
    }

    const onResume = () => {
      const startedAt = stalledAtRef.current
      if (startedAt === null) return
      stalledAtRef.current = null

      const seconds = Math.round((Date.now() - startedAt) / 1000)
      if (seconds < MIN_STALL_SECONDS) return

      // Không `await`: học sinh đang nghe, không có gì phải chờ ở đây. Thất bại thì
      // mất phần bù của LẦN NÀY — chấp nhận được, và không được làm audio giật.
      void reportStall(token, seconds)
        .then((r) => onCreditRef.current?.(r.stallCreditSeconds))
        .catch(() => {
          // Mạng đang tệ (đó là lý do có stall). Lần nghẽn sau sẽ báo lại.
        })
    }

    for (const el of [ea, eb]) {
      el.addEventListener('waiting', onWaiting)
      el.addEventListener('stalled', onWaiting)
      el.addEventListener('playing', onResume)
      // `ended` cũng chốt phép đo: nghẽn ở cuối file thì `playing` không bắn nữa.
      el.addEventListener('ended', onResume)
    }
    return () => {
      for (const el of [ea, eb]) {
        el.removeEventListener('waiting', onWaiting)
        el.removeEventListener('stalled', onWaiting)
        el.removeEventListener('playing', onResume)
        el.removeEventListener('ended', onResume)
      }
    }
  }, [els, enabled, token])

  return { noteSwap }
}
