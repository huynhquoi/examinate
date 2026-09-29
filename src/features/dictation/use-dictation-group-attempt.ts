/**
 * Trạng thái làm bài của MỘT đoạn `/dictation/:examId/:groupId` — tách khỏi route
 * (cùng tiền lệ `use-practice-start-session.ts` bên `/practice`). `submit` chép
 * nguyên logic từ hook trạng thái cũ của `/dictation` (đã xoá, phase 02 — route lồng
 * nhau): đếm ô bằng `parseMarkedText`, `durationSeconds` tính từ `startedAt`.
 *
 * `group` CỐ ĐỊNH suốt vòng đời hook — nơi gọi (`dictation-group-doing.tsx`) mount
 * lại TOÀN BỘ component chứa hook này (`key={groupId}`) mỗi khi đổi đoạn, nên
 * `startedAt`/`answers` không cần reset thủ công khi `group` đổi.
 *
 * `onSubmitted` do ROUTE quyết định (gọi `allowLeave()` tắt `useLeaveAttemptGuard`
 * RỒI `navigate(...)` sang `:groupId/result`) — hook này không biết gì về
 * guard/router, chỉ báo `DictationResult` lên cho route xử lý điều hướng.
 */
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
  /** Mốc bắt đầu tính giờ — chụp lúc component (keyed theo `groupId`) mount. */
  const [startedAt] = useState(() => Date.now())
  const guard = useSubmitGuard()

  const setAnswer = useCallback((index: number, value: string) => {
    setAnswers((prev) => ({ ...prev, [index]: value }))
  }, [])

  /** Nộp bài — server chấm lại từ đầu, KHÔNG tin điểm client tự tính (nếu có). */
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
