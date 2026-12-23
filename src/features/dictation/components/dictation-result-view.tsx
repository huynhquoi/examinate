import { formatCountdown } from '@/features/exam/timer-math'
import { vocabZoneProps } from '@/features/vocab/capture/vocab-zone'
import type { DictationResult } from '../dictation-types'
import { ClozeTranscript } from './cloze-transcript'

type Props = {
  result: DictationResult
  source?: { examId: string; groupId: string }
}

export function DictationResultView({ result, source }: Props) {
  const answersByIndex = Object.fromEntries(result.answers.map((a, i) => [i, a]))
  const correctByIndex = Object.fromEntries(result.correct.map((c, i) => [i, c]))

  return (
    <div {...vocabZoneProps(source ? { kind: 'dictation', ...source } : null)} className="space-y-4">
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
