/**
 * Máy hai-phase của full test luyện tập: Nghe → Đọc, tách khỏi `practice-full-test.tsx`
 * để file đó ở dưới 200 dòng (đúng tiền lệ phase 03: `use-practice-flow.ts` /
 * `use-practice-identity.ts`). DEVIATION so với phase-04.md (chỉ liệt kê 2 file `Tạo`)
 * — cùng lý do với `use-listening-playback.ts`.
 *
 * Chuyển từ Nghe sang Đọc khi băng hết HOẶC quá `duration_listening` (lưới an toàn
 * cho audio lỗi metadata) — `duration_listening` LUÔN lấy từ payload, không hằng số
 * hoá ở đây. Đồng hồ Đọc đếm từ lúc VÀO phase (không phải lúc mount component), và
 * gọi `onReadingTimeUp` đúng MỘT LẦN khi hết giờ (tự nộp — clamp-không-reject §7).
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { useListeningPlayback } from './use-listening-playback'

type Phase = 'listening' | 'reading'

export function useFullTestPhase(
  exam: { duration_listening: number; duration_reading: number },
  /** `session.audioSegments.length > 0` — KHÔNG phải cờ `hasListening` của hub. */
  hasAudioSegments: boolean,
  listening: ReturnType<typeof useListeningPlayback>,
  onReadingTimeUp: () => void,
) {
  // Đề luôn có audio khi hub cho mở nút Full test — `reading` ngay từ đầu chỉ là
  // lưới an toàn nếu `audioSegments` rỗng ngoài dự kiến.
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
      const timedOut = listening.offsetAt() >= exam.duration_listening
      if (listening.finished || timedOut) goToReading()
    }, 1000)
    return () => window.clearInterval(id)
  }, [phase, listening.started, listening.finished, listening.offsetAt, exam.duration_listening, goToReading])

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

  const readingRemaining = phase === 'reading' ? Math.max(0, exam.duration_reading - readingElapsed) : null

  const timeUpFiredRef = useRef(false)
  useEffect(() => {
    if (readingRemaining === null || readingRemaining > 0 || timeUpFiredRef.current) return
    timeUpFiredRef.current = true
    onReadingTimeUp()
  }, [readingRemaining, onReadingTimeUp])

  return { phase, readingRemaining }
}
