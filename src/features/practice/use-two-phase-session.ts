/**
 * Máy hai-phase Nghe → Đọc, dùng CHUNG cho "Full test" (7 part) VÀ lựa chọn NHIỀU
 * part tự do trộn Nghe+Đọc (feedback: "cho trộn được luôn"). Ba ca chỉ khác nhau ở
 * BA THAM SỐ truyền vào — không khác nhau ở máy trạng thái:
 *
 *   - Full test:  listeningCeilingSeconds = min(tổng audio đã chọn, 7200)
 *                 readingLimitSeconds     = null (không dùng — xem totalLimitSeconds)
 *                 totalLimitSeconds       = FULL_TEST_SECONDS (7200, CLAUDE.md §3)
 *   - Mixed part: listeningCeilingSeconds = tổng audio đã chọn + đệm an toàn
 *                 readingLimitSeconds     = giờ HS tự chọn ở PartPicker (hoặc null)
 *                 totalLimitSeconds       = null
 *
 * Tên cũ `useFullTestPhase` chỉ đúng một nửa sau khi thêm ca mixed — đổi tên để
 * không nói dối về việc hàm này dùng ở đâu.
 *
 * Chuyển từ Nghe sang Đọc khi băng hết HOẶC quá `listeningCeilingSeconds` (lưới an
 * toàn cho audio lỗi metadata) — logic này GIỐNG NHAU ở cả hai ca, không phụ thuộc
 * `totalLimitSeconds`.
 *
 * ─── HAI ĐỒNG HỒ, HAI MỐC KHÁC NHAU (phase 03, Key Insight 3) ────────────────
 *
 * Mixed part (`totalLimitSeconds === null`): đồng hồ CHỈ chạy trong phase Đọc, mốc
 * = lúc VÀO phase đó (hành vi CŨ, giữ nguyên) — `remaining` là `null` suốt phase Nghe.
 *
 * Full test (`totalLimitSeconds !== null`): đồng hồ CHUNG cho CẢ HAI phase, mốc =
 * lúc MOUNT, và `totalLimitSeconds` là số giây CÒN LẠI tại mốc đó — caller trừ sẵn
 * thời gian lượt này đã trôi theo đồng hồ server (`session.elapsedSeconds`), nên F5
 * giữa bài KHÔNG được thêm 120 phút mới (CLAUDE.md §6: đồng hồ chung không dừng khi
 * mất tiến độ). Audio vẫn chỉ phát sau khi bấm "Bắt đầu" (user gesture) — đồng hồ
 * không chờ nút đó. `remaining` hiện SUỐT cả hai phase; về 0 ở BẤT KỲ phase nào →
 * `onTimeUp` (tự nộp).
 *
 * Tính `remaining` từ `Date.now() − mốc`, KHÔNG đếm tick — `setInterval` bị trình
 * duyệt throttle khi tab nền, đếm tick sẽ lệch giờ (Risk Assessment).
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { useListeningPlayback } from './use-listening-playback'

type Phase = 'listening' | 'reading'

export function useTwoPhaseSession(
  listeningCeilingSeconds: number,
  /** `null` = không giới hạn (đếm lên, không tự nộp) — dùng cho mixed part khi HS chọn "Không giới hạn". Bỏ qua hẳn khi `totalLimitSeconds` khác `null`. */
  readingLimitSeconds: number | null,
  /** Khác `null` → full test: số giây CÒN LẠI tính từ lúc mount, đồng hồ CHUNG thay hẳn `readingLimitSeconds` (xem đầu file). */
  totalLimitSeconds: number | null,
  /** `session.audioSegments.length > 0` — KHÔNG phải cờ `hasListening` của hub. */
  hasAudioSegments: boolean,
  listening: ReturnType<typeof useListeningPlayback>,
  onTimeUp: () => void,
) {
  // Luôn có audio khi caller cho mở nhánh này — `reading` ngay từ đầu chỉ là lưới
  // an toàn nếu `audioSegments` rỗng ngoài dự kiến.
  const [phase, setPhase] = useState<Phase>(hasAudioSegments ? 'listening' : 'reading')

  const goToReading = useCallback(() => setPhase('reading'), [])

  // Phụ thuộc đúng 3 field ĐỌC bên trong (started/finished/offsetAt), KHÔNG phải cả
  // object `listening` — nó là object literal MỚI mỗi lần `use-listening-playback`
  // render (không `useMemo`), nên coi cả object là dependency làm effect bị
  // teardown/setup lại ở MỌI re-render (kể cả re-render không liên quan, như chọn
  // đáp án một câu Nghe) thay vì chỉ khi `started`/`finished` thật sự đổi giá trị.
  useEffect(() => {
    if (phase !== 'listening' || !listening.started) return
    const id = window.setInterval(() => {
      const timedOut = listening.offsetAt() >= listeningCeilingSeconds
      if (listening.finished || timedOut) goToReading()
    }, 1000)
    return () => window.clearInterval(id)
  }, [phase, listening.started, listening.finished, listening.offsetAt, listeningCeilingSeconds, goToReading])

  // ── Full test: đồng hồ CHUNG, mốc = lúc mount (xem đầu file) ─────────────────────
  const totalAnchorRef = useRef(Date.now())
  const [totalRemaining, setTotalRemaining] = useState<number | null>(
    totalLimitSeconds === null ? null : Math.max(0, totalLimitSeconds),
  )
  useEffect(() => {
    if (totalLimitSeconds === null) return
    const id = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - totalAnchorRef.current) / 1000)
      setTotalRemaining(Math.max(0, totalLimitSeconds - elapsed))
    }, 1000)
    return () => window.clearInterval(id)
  }, [totalLimitSeconds])

  // ── Mixed part: đồng hồ CHỈ trong phase Đọc, mốc = lúc VÀO phase (hành vi CŨ,
  // chỉ hoạt động khi `totalLimitSeconds` là null — full test không dùng nhánh này). ─
  const readingStartRef = useRef<number | null>(null)
  const [readingElapsed, setReadingElapsed] = useState(0)

  useEffect(() => {
    if (totalLimitSeconds !== null) return
    if (phase === 'reading' && readingStartRef.current === null) {
      readingStartRef.current = Date.now()
      setReadingElapsed(0)
    }
  }, [phase, totalLimitSeconds])

  useEffect(() => {
    if (totalLimitSeconds !== null || phase !== 'reading') return
    const id = window.setInterval(() => {
      if (readingStartRef.current !== null) {
        setReadingElapsed(Math.floor((Date.now() - readingStartRef.current) / 1000))
      }
    }, 1000)
    return () => window.clearInterval(id)
  }, [phase, totalLimitSeconds])

  const readingOnlyRemaining =
    totalLimitSeconds === null && phase === 'reading' && readingLimitSeconds !== null
      ? Math.max(0, readingLimitSeconds - readingElapsed)
      : null

  const remaining = totalLimitSeconds !== null ? totalRemaining : readingOnlyRemaining

  const timeUpFiredRef = useRef(false)
  useEffect(() => {
    if (remaining === null || remaining > 0 || timeUpFiredRef.current) return
    timeUpFiredRef.current = true
    onTimeUp()
  }, [remaining, onTimeUp])

  return { phase, remaining }
}
