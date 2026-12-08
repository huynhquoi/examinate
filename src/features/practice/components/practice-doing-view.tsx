import { useCallback, useRef } from 'react'
import { FULL_TEST_SECONDS, LISTENING_PARTS, READING_PARTS } from '@/lib/toeic-constants'
import type { PracticeResult } from '../practice-types'
import type { PracticeDoingInput } from '../use-practice-start-session'
import { PracticeListening } from './practice-listening'
import { PracticeSessionView } from './practice-session'
import { PracticeTwoPhaseSession } from './practice-two-phase-session'

const LISTENING = new Set<number>(LISTENING_PARTS)
const READING = new Set<number>(READING_PARTS)

// Safety margin so a slightly long tape is not cut off before the reading phase starts.
const MIXED_LISTENING_BUFFER_SECONDS = 60

type Props = {
  identityToken: string
  screen: PracticeDoingInput
  onSubmitted: (result: PracticeResult) => void
}

export function PracticeDoingView({ identityToken, screen, onSubmitted }: Props) {
  const { examTitle, parts, session } = screen

  // Duration is measured on the client; the server only clamps it for display, it never affects scoring.
  const mountedAtRef = useRef(Date.now())
  const getDurationSeconds = useCallback(
    () => Math.max(0, Math.round((Date.now() - mountedAtRef.current) / 1000)),
    [],
  )

  // Full test: hard 120-minute countdown anchored to the server clock (elapsedSeconds), so F5 cannot reset it.
  if (parts === null) {
    const audioTotalSeconds = session.audioSegments.reduce((sum, s) => sum + s.durationSeconds, 0)
    return (
      <PracticeTwoPhaseSession
        identityToken={identityToken}
        examTitle={examTitle}
        scopeLabel="Full test"
        listeningCeilingSeconds={Math.min(audioTotalSeconds, FULL_TEST_SECONDS)}
        readingLimitSeconds={null}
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
