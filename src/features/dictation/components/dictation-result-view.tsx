/**
 * Kết quả MỘT lượt luyện nghe điền từ — dùng CHUNG sau khi nộp
 * (`routes/dictation-group-result.tsx`, phase 02), lịch sử (`routes/dictation-attempt.tsx`),
 * và phase 05 (trang học viên của GV).
 *
 * Nhận nguyên khối `DictationResult` (khớp response `dictation-submit` +
 * `dictation-history?action=detail`) — không tách tham số lẻ, để ba nơi gọi không
 * phải tự map field.
 */
import { formatCountdown } from '@/features/exam/timer-math'
import type { DictationResult } from '../dictation-types'
import { ClozeTranscript } from './cloze-transcript'

type Props = {
  result: DictationResult
}

export function DictationResultView({ result }: Props) {
  const answersByIndex = Object.fromEntries(result.answers.map((a, i) => [i, a]))
  const correctByIndex = Object.fromEntries(result.correct.map((c, i) => [i, c]))

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4">
        <span className="text-lg font-semibold">
          Đúng {result.correctCount}/{result.blanksTotal} ô
        </span>
        <span className="text-muted-foreground text-sm">
          Thời gian: {formatCountdown(result.durationSeconds)}
        </span>
      </div>
      <ClozeTranscript
        markedText={result.markedText}
        answers={answersByIndex}
        correctByIndex={correctByIndex}
      />
    </div>
  )
}
