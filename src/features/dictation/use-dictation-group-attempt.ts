import { useCallback, useState } from 'react'
import { useSubmitGuard } from '@/hooks/use-submit-guard'
import { parseMarkedText } from '@/lib/dictation/marked-text'
import { PracticeRejectedError } from '@/features/practice/practice-api'
import { dictationSubmit } from './dictation-api'
import type { DictationGroup, DictationResult } from './dictation-types'

export function useDictationGroupAttempt(
  identityToken: string,
  examId: string,
  group: DictationGroup,
  onSubmitted: (result: DictationResult) => void,
) {
  const [answers, setAnswers] = useState<Record<number, string>>({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [startedAt] = useState(() => Date.now())
  const guard = useSubmitGuard()

  const setAnswer = useCallback((index: number, value: string) => {
    setAnswers((prev) => ({ ...prev, [index]: value }))
  }, [])

  const submit = useCallback(() => {
    void guard.run(async () => {
      setSubmitError(null)

      const blankCount = parseMarkedText(group.markedText).filter((t) => t.kind === 'blank').length
      const answerList = Array.from({ length: blankCount }, (_, i) => answers[i] ?? '')
      const durationSeconds = Math.max(0, Math.round((Date.now() - startedAt) / 1000))

      try {
        const result = await dictationSubmit(identityToken, {
          examId,
          groupId: group.id,
          answers: answerList,
          blankCount,
          durationSeconds,
        })
        onSubmitted(result)
      } catch (err) {
        setSubmitError(
          err instanceof PracticeRejectedError ? err.message : 'Nộp bài thất bại. Kiểm tra mạng rồi thử lại.',
        )
      }
    })
  }, [guard.run, group, answers, startedAt, identityToken, examId, onSubmitted])

  return { answers, setAnswer, submit, submitError, pending: guard.pending }
}
