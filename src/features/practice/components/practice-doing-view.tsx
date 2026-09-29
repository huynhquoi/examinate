/**
 * Rẽ nhánh của trang làm bài `/practice/:examId/do` (phase 01: route con, tách khỏi
 * `routes/practice-exam-do.tsx` để route đó ở dưới 200 dòng — cùng tiền lệ tách máy
 * trạng thái cũ (`use-practice-identity.ts`, và bản trước đó gộp cả bốn màn) ra
 * nhiều file nhỏ).
 *
 * Rẽ BỐN: full test (`parts === null`) · trộn Nghe+Đọc · chỉ Nghe · chỉ Đọc (mặc
 * định). "Trộn" và "full test" dùng CHUNG `PracticeTwoPhaseSession` — khác nhau ở
 * scopeLabel/trần giờ truyền vào, không khác ở máy trạng thái (xem
 * `use-two-phase-session.ts`).
 *
 * `mountedAtRef`/`getDurationSeconds` (phase 03, Key Insight 1): MỘT mốc mount duy
 * nhất cho cả màn `doing`, truyền xuống CẢ BA kiểu session — "thời gian làm bài" HS
 * báo lúc nộp luôn tính từ đây, không phải từ lúc mỗi session con tự mount (dù thực
 * tế lệch nhau không đáng kể — một chỗ tính là để không lặp lại boilerplate `Date.now()`
 * ở 3 file).
 *
 * KHÔNG còn `onDirtyChange` (phase 01, Key Insight #7): `beforeunload` chỉ-khi-dirty
 * của máy trạng thái cũ đã thay bằng `useLeaveAttemptGuard` — chặn LUÔN ở
 * `routes/practice-exam-do.tsx`, không cần biết học sinh đã chọn câu nào chưa.
 */
import { useCallback, useRef } from 'react'
import { FULL_TEST_SECONDS, LISTENING_PARTS, READING_PARTS } from '@/lib/toeic-constants'
import type { PracticeResult } from '../practice-types'
import type { PracticeDoingInput } from '../use-practice-start-session'
import { PracticeListening } from './practice-listening'
import { PracticeSessionView } from './practice-session'
import { PracticeTwoPhaseSession } from './practice-two-phase-session'

const LISTENING = new Set<number>(LISTENING_PARTS)
const READING = new Set<number>(READING_PARTS)

/**
 * Trần an toàn cho phase Nghe khi lựa chọn TRỘN Nghe+Đọc (không phải full test) —
 * lưới bắt audio lỗi metadata, KHÔNG phải giới hạn thật (băng hết là tự chuyển phase
 * trước ngưỡng này). Full test dùng tổng audio thật của đề (xem bên dưới); lựa chọn
 * tự do có thể chỉ vài chục giây audio nên cần trần riêng — 60s dư nhiều so với
 * vài đoạn audio ngắn của một lựa chọn tự do.
 */
const MIXED_LISTENING_BUFFER_SECONDS = 60

type Props = {
  identityToken: string
  screen: PracticeDoingInput
  onSubmitted: (result: PracticeResult) => void
}

export function PracticeDoingView({ identityToken, screen, onSubmitted }: Props) {
  const { examTitle, parts, session } = screen

  const mountedAtRef = useRef(Date.now())
  const getDurationSeconds = useCallback(
    () => Math.max(0, Math.round((Date.now() - mountedAtRef.current) / 1000)),
    [],
  )

  if (parts === null) {
    // Trần phase Nghe = min(tổng audio thật của đề, 7200) — KHÔNG còn dùng
    // `exam.duration_listening`/`duration_reading` (cột giữ ở schema nhưng hết vai
    // trò quyết định deadline từ phase 03, CLAUDE.md §3).
    const audioTotalSeconds = session.audioSegments.reduce((sum, s) => sum + s.durationSeconds, 0)
    return (
      <PracticeTwoPhaseSession
        identityToken={identityToken}
        examTitle={examTitle}
        scopeLabel="Full test"
        listeningCeilingSeconds={Math.min(audioTotalSeconds, FULL_TEST_SECONDS)}
        readingLimitSeconds={null}
        // Số giây CÒN LẠI của lượt — trừ thời gian đã trôi theo đồng hồ server, nên F5
        // giữa bài không được thêm 120 phút mới (CLAUDE.md §6).
        totalLimitSeconds={Math.max(0, FULL_TEST_SECONDS - session.elapsedSeconds)}
        session={session}
        getDurationSeconds={getDurationSeconds}
        onSubmitted={onSubmitted}
      />
    )
  }

  const hasListening = parts.some((p) => LISTENING.has(p))
  const hasReading = parts.some((p) => READING.has(p))

  if (hasListening && hasReading) {
    const listeningCeilingSeconds =
      session.audioSegments.reduce((sum, s) => sum + s.durationSeconds, 0) + MIXED_LISTENING_BUFFER_SECONDS
    return (
      <PracticeTwoPhaseSession
        identityToken={identityToken}
        examTitle={examTitle}
        scopeLabel={`Part ${parts.join(', ')}`}
        listeningCeilingSeconds={listeningCeilingSeconds}
        readingLimitSeconds={session.timeLimitSeconds}
        totalLimitSeconds={null}
        session={session}
        getDurationSeconds={getDurationSeconds}
        onSubmitted={onSubmitted}
      />
    )
  }

  if (hasListening) {
    return (
      <PracticeListening
        identityToken={identityToken}
        examTitle={examTitle}
        parts={parts}
        session={session}
        getDurationSeconds={getDurationSeconds}
        onSubmitted={onSubmitted}
      />
    )
  }

  return (
    <PracticeSessionView
      identityToken={identityToken}
      examTitle={examTitle}
      parts={parts}
      session={session}
      getDurationSeconds={getDurationSeconds}
      onSubmitted={onSubmitted}
    />
  )
}
