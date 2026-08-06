/**
 * Rẽ nhánh 'doing' của `/practice` — tách khỏi `routes/practice.tsx` để route đó ở
 * dưới 200 dòng (cùng tiền lệ tách `use-practice-flow.ts`/`use-practice-identity.ts`).
 *
 * Rẽ BỐN: full test (`parts === null`) · trộn Nghe+Đọc · chỉ Nghe · chỉ Đọc (mặc
 * định). "Trộn" và "full test" dùng CHUNG `PracticeTwoPhaseSession` — khác nhau ở
 * scopeLabel/trần giờ truyền vào, không khác ở máy trạng thái (xem
 * `use-two-phase-session.ts`).
 */
import { LISTENING_PARTS, READING_PARTS } from '@/lib/toeic-constants'
import type { PracticeResult } from '../practice-types'
import type { Screen } from '../use-practice-flow'
import { PracticeListening } from './practice-listening'
import { PracticeSessionView } from './practice-session'
import { PracticeTwoPhaseSession } from './practice-two-phase-session'

const LISTENING = new Set<number>(LISTENING_PARTS)
const READING = new Set<number>(READING_PARTS)

/**
 * Trần an toàn cho phase Nghe khi lựa chọn TRỘN Nghe+Đọc (không phải full test) —
 * lưới bắt audio lỗi metadata, KHÔNG phải giới hạn thật (băng hết là tự chuyển phase
 * trước ngưỡng này). Full test dùng `exam.duration_listening` (2700s cố định); lựa
 * chọn tự do có thể chỉ vài chục giây audio nên cần trần riêng — 60s dư nhiều so với
 * vài đoạn audio ngắn của một lựa chọn tự do.
 */
const MIXED_LISTENING_BUFFER_SECONDS = 60

type Props = {
  identityToken: string
  screen: Extract<Screen, { kind: 'doing' }>
  onDirtyChange: (dirty: boolean) => void
  onSubmitted: (result: PracticeResult) => void
}

export function PracticeDoingView({ identityToken, screen, onDirtyChange, onSubmitted }: Props) {
  const { examTitle, parts, session } = screen

  if (parts === null) {
    return (
      <PracticeTwoPhaseSession
        identityToken={identityToken}
        examTitle={examTitle}
        scopeLabel="Full test"
        listeningCeilingSeconds={session.exam.duration_listening}
        readingLimitSeconds={session.exam.duration_reading}
        session={session}
        onDirtyChange={onDirtyChange}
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
        readingLimitSeconds={session.selfTimerSeconds}
        session={session}
        onDirtyChange={onDirtyChange}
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
        onDirtyChange={onDirtyChange}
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
      onDirtyChange={onDirtyChange}
      onSubmitted={onSubmitted}
    />
  )
}
