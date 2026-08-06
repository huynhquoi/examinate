/**
 * Máy hai-phase Nghe → Đọc, dùng CHUNG cho "Full test" (7 part) VÀ lựa chọn NHIỀU
 * part tự do trộn Nghe+Đọc (feedback: "cho trộn được luôn"). Hai ca chỉ khác nhau ở
 * HAI SỐ truyền vào — không khác nhau ở máy trạng thái:
 *
 *   - Full test:  listeningCeilingSeconds = exam.duration_listening (2700s cố định)
 *                 readingLimitSeconds     = exam.duration_reading (4500s cố định)
 *   - Mixed part: listeningCeilingSeconds = tổng audio đã chọn + đệm an toàn
 *                 readingLimitSeconds     = giờ HS tự chọn ở PartPicker (hoặc null)
 *
 * Tên cũ `useFullTestPhase` chỉ đúng một nửa sau khi thêm ca mixed — đổi tên để
 * không nói dối về việc hàm này dùng ở đâu.
 *
 * Chuyển từ Nghe sang Đọc khi băng hết HOẶC quá `listeningCeilingSeconds` (lưới an
 * toàn cho audio lỗi metadata). Đồng hồ Đọc đếm từ lúc VÀO phase (không phải lúc
 * mount component); `readingLimitSeconds = null` nghĩa là không giới hạn — đếm lên,
 * không tự nộp (cùng quy ước `practice-session.tsx`). Gọi `onReadingTimeUp` đúng MỘT
 * LẦN khi hết giờ (tự nộp — clamp-không-reject §7).
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { useListeningPlayback } from './use-listening-playback'

type Phase = 'listening' | 'reading'

export function useTwoPhaseSession(
  listeningCeilingSeconds: number,
  /** `null` = không giới hạn (đếm lên, không tự nộp) — dùng cho mixed part khi HS chọn "Không giới hạn". */
  readingLimitSeconds: number | null,
  /** `session.audioSegments.length > 0` — KHÔNG phải cờ `hasListening` của hub. */
  hasAudioSegments: boolean,
  listening: ReturnType<typeof useListeningPlayback>,
  onReadingTimeUp: () => void,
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

  const readingStartRef = useRef<number | null>(null)
  const [readingElapsed, setReadingElapsed] = useState(0)

  useEffect(() => {
    if (phase === 'reading' && readingStartRef.current === null) {
      readingStartRef.current = Date.now()
      setReadingElapsed(0)
    }
  }, [phase])

  useEffect(() => {
    if (phase !== 'reading') return
    const id = window.setInterval(() => {
      if (readingStartRef.current !== null) {
        setReadingElapsed(Math.floor((Date.now() - readingStartRef.current) / 1000))
      }
    }, 1000)
    return () => window.clearInterval(id)
  }, [phase])

  const readingRemaining =
    phase === 'reading' && readingLimitSeconds !== null
      ? Math.max(0, readingLimitSeconds - readingElapsed)
      : null

  const timeUpFiredRef = useRef(false)
  useEffect(() => {
    if (readingRemaining === null || readingRemaining > 0 || timeUpFiredRef.current) return
    timeUpFiredRef.current = true
    onReadingTimeUp()
  }, [readingRemaining, onReadingTimeUp])

  return { phase, readingRemaining }
}
