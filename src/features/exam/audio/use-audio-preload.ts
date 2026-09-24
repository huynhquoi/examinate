/**
 * Preload file audio đầu tiên TRƯỚC khi cho bấm "Bắt đầu". CLAUDE.md §6.
 *
 * ─── VÌ SAO PHẢI CHỜ ────────────────────────────────────────────────────────
 *
 * Đồng hồ tự chọn (nếu có) chạy từ lúc bấm Bắt đầu. Nếu cho bấm khi Part 1 chưa có
 * bytes nào, học viên mạng yếu sẽ ngồi nhìn màn hình im lặng trong lúc thời gian đã
 * bắt đầu đếm — không có cách nào bù lại giây đã mất vì audio chưa từng chạy để mà
 * "đứng".
 *
 * CHỈ chờ Part 1 (~3 MB), không chờ cả 21 MB: ba file còn lại preload nền trong lúc
 * đang phát (§6). Chờ hết là màn hình Bắt đầu treo vài phút trên mạng yếu.
 *
 * ─── BUG 1 (phase-04.md KI8): TIMEOUT 15S ──────────────────────────────────
 *
 * Bản trước chỉ lắng nghe `canplaythrough` VÀ `error` — mạng chặn request (proxy
 * trường học, tường lửa) đôi khi không bắn NEITHER sự kiện nào: request treo lơ
 * lửng, không bao giờ thành công cũng không bao giờ thất bại rõ ràng. Kết quả:
 * `ready` kẹt `false` VĨNH VIỄN, nút "Bắt đầu" không bao giờ mở — học sinh bị khoá
 * ra khỏi bài thi của chính mình vì một request treo, không phải vì audio thật sự
 * lỗi. Timeout là lưới AN TOÀN THỨ BA (cùng hàng `canplaythrough`/`error`): hết 15s
 * mà chưa có tín hiệu nào → coi như lỗi, mở nút kèm cảnh báo `failed` (đã có UI xử
 * lý sẵn, xem `onError` bên dưới) — quyết định "audio có phát được không" giao lại
 * cho con người lúc phát, không phải khoá cứng ở màn chờ.
 */
import { useEffect, useRef, useState } from 'react'
import { mediaUrl } from '../exam-api'

/** Hết chừng này mà chưa có `canplaythrough`/`error` nào → coi như lỗi, mở nút. */
const PRELOAD_TIMEOUT_MS = 15_000

export type PreloadState = {
  ready: boolean
  /** 0–1. Ước lượng từ `buffered`, chỉ để vẽ thanh tiến trình. */
  progress: number
  /** Tải thất bại (hoặc timeout) — nút Bắt đầu vẫn phải mở, xem ghi chú dưới. */
  failed: boolean
}

export function useAudioPreload(path: string | null): PreloadState {
  const [state, setState] = useState<PreloadState>({ ready: false, progress: 0, failed: false })
  const elRef = useRef<HTMLAudioElement | null>(null)

  useEffect(() => {
    if (path === null) {
      // Đề Reading-only: không có gì để chờ.
      setState({ ready: true, progress: 1, failed: false })
      return
    }

    const el = new Audio()
    elRef.current = el
    el.preload = 'auto'
    el.src = mediaUrl(path)

    const readProgress = () => {
      // `buffered` có thể rỗng hoặc nhiều đoạn; chỉ cần đoạn đầu để vẽ tiến trình.
      if (el.buffered.length === 0 || !Number.isFinite(el.duration) || el.duration === 0) return
      setState((s) => (s.ready ? s : { ...s, progress: Math.min(1, el.buffered.end(0) / el.duration) }))
    }

    const onReady = () => {
      clearTimeout(timeoutId)
      setState({ ready: true, progress: 1, failed: false })
    }

    /**
     * Tải lỗi → VẪN cho bấm Bắt đầu.
     *
     * Chặn nút vĩnh viễn là khoá học sinh ra khỏi bài thi của mình vì một lỗi mạng.
     * Cho vào, audio sẽ tự thử lại khi phát; nếu vẫn không được thì GV xử lý — nhưng
     * đó là quyết định của con người, không phải của một nút disabled.
     */
    const onError = () => {
      clearTimeout(timeoutId)
      setState({ ready: true, progress: 0, failed: true })
    }

    // Bug 1 (KI8): mạng treo lơ lửng không bắn `canplaythrough` LẪN `error` — timeout
    // là lưới an toàn thứ ba, coi như lỗi sau 15s im lặng.
    const timeoutId = setTimeout(onError, PRELOAD_TIMEOUT_MS)

    el.addEventListener('progress', readProgress)
    el.addEventListener('canplaythrough', onReady)
    el.addEventListener('error', onError)
    el.load()

    return () => {
      clearTimeout(timeoutId)
      el.removeEventListener('progress', readProgress)
      el.removeEventListener('canplaythrough', onReady)
      el.removeEventListener('error', onError)
      // Ngắt tải dở: bỏ src rồi `load()` để browser thả kết nối.
      el.src = ''
      el.load()
      elRef.current = null
    }
  }, [path])

  return state
}
