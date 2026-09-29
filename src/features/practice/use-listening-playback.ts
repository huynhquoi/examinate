/**
 * Lớp phát audio dùng CHUNG giữa `practice-listening.tsx` (luyện một part Nghe) và
 * `practice-two-phase-session.tsx` (phase Nghe của full test) — tách riêng để cả hai file ở
 * dưới 200 dòng, đúng tiền lệ tách `use-practice-identity.ts`/`use-practice-start-session.ts`
 * (phase 01) khỏi máy trạng thái gộp cũ.
 *
 * DEVIATION so với phase-04.md (chỉ liệt kê 2 file `Tạo`): logic phát audio + preload +
 * "giữ group cuối sau khi hết băng" giống hệt nhau ở cả hai nơi dùng, tách ra là đúng
 * DRY và đúng gợi ý ở Risk Assessment của phase-04.md ("tái dùng thân practice-listening
 * cho phase Nghe").
 *
 * ─── SEAM VỚI BÀI THI THẬT LÀ `offsetAt` ────────────────────────────────────
 * `useSequentialAudio`/`useAudioPreload`/`listening-timeline` dùng lại NGUYÊN VẸN,
 * KHÔNG sửa dòng nào. Bài thi thật neo `offsetAt` vào giờ SERVER; ở đây neo vào
 * `Date.now() - startedAtMs` — không có điểm vào sổ nên không cần wall-clock server,
 * và không có bộ phát hiện nghẽn mạng hay đường báo nghẽn lên server vì không có gì để bù.
 *
 * `startedAtMs` sống trong REF, không phải state: `start()` phải đọc được giá trị vừa
 * ghi NGAY trong cùng lần gọi (không đợi re-render) — nếu để trong state, `offsetAt`
 * truyền cho `useSequentialAudio` ở lần gọi `start()` đầu tiên vẫn là closure cũ đọc
 * `startedAtMs === null`, và audio sẽ tính offset sai ngay từ giây đầu.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { inPlayOrder, type AudioSegment } from '@/features/exam/audio/listening-timeline'
import { useAudioPreload } from '@/features/exam/audio/use-audio-preload'
import { useSequentialAudio } from '@/features/exam/audio/use-sequential-audio'

export function useListeningPlayback(segments: AudioSegment[]) {
  const ordered = useMemo(() => inPlayOrder(segments), [segments])
  const firstPath = ordered[0]?.path ?? null
  const preload = useAudioPreload(firstPath)

  const startedAtRef = useRef<number | null>(null)
  const [started, setStarted] = useState(false)
  const [startError, setStartError] = useState(false)

  const offsetAt = useCallback(() => {
    if (startedAtRef.current === null) return 0
    return (Date.now() - startedAtRef.current) / 1000
  }, [])

  const audio = useSequentialAudio(segments, offsetAt)

  /** Đóng dấu lúc BẤM — chính là user gesture cho autoplay policy, và là mốc offset. */
  const start = useCallback(() => {
    if (startedAtRef.current !== null) return
    startedAtRef.current = Date.now()
    setStarted(true)
    setStartError(false)
    void audio.start().catch(() => setStartError(true))
  }, [audio])

  /**
   * Thử phát lại SAU khi đã bấm Bắt đầu (ví dụ `play()` bị autoplay policy từ chối
   * lần đầu). KHÔNG dời `startedAtRef` — offset vẫn tính từ mốc gốc, nên gọi lại
   * chỉ tiếp tục đúng vị trí hiện tại, không phát lại từ đầu.
   */
  const retry = useCallback(() => {
    if (startedAtRef.current === null) return
    void audio
      .start()
      .then(() => setStartError(false))
      .catch(() => setStartError(true))
  }, [audio])

  /**
   * Khi băng hết, `useSequentialAudio` đưa `currentGroupId` về `null` (xem `onEnded`
   * trong `use-sequential-audio.ts`). Học sinh vẫn cần thấy nhóm câu CUỐI để chọn nốt
   * đáp án — nên giữ group KHÔNG-null gần nhất, không theo group hiện tại.
   */
  const [lastGroupId, setLastGroupId] = useState<string | null>(null)
  useEffect(() => {
    if (audio.currentGroupId !== null) setLastGroupId(audio.currentGroupId)
  }, [audio.currentGroupId])

  return {
    preload,
    started,
    start,
    retry,
    startError,
    refs: audio.refs,
    currentPart: audio.currentPart,
    /** Group cần hiện: đang phát, hoặc group cuối nếu băng đã hết. */
    displayGroupId: audio.finished ? lastGroupId : audio.currentGroupId,
    finished: audio.finished,
    /**
     * Giây đã trôi kể từ lúc bấm Bắt đầu (0 nếu chưa bấm). Cho caller tự lập lưới an
     * toàn "quá N giây thì coi như xong" (full test dùng để chốt phase Nghe kể cả khi
     * audio không tự báo `finished`, ví dụ metadata lỗi) mà không phải đọc lại
     * `startedAtRef` — ref đó không lộ ra ngoài hook.
     */
    offsetAt,
  }
}
