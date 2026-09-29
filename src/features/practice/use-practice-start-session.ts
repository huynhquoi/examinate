/**
 * Gọi `practice-start` lúc mount `/practice/:examId/do` (phase 01) — thay hẳn cơ chế
 * `startPractice`/`startDirect` của máy trạng thái `detail → picking → doing →
 * review` cũ (đã xoá cùng route pivot phase 01): giờ chỉ CÒN MỘT nơi bắt đầu một
 * lượt luyện tập, đúng lúc học sinh vào trang làm bài (không còn gọi sớm ở
 * `setup`/`detail` — Key Insight #4, phase-01.md).
 *
 * Effect phụ thuộc `search` — CHUỖI thô của query, KHÔNG phải mảng `parts` đã parse.
 * `parsePracticeStepParams` chạy LẠI bên trong effect mỗi lần effect đó chạy; nếu để
 * `parts` (mảng mới mỗi lần gọi hàm) làm dependency thì mỗi render sinh ra reference
 * khác, effect chạy lại vô hạn → gọi `practice-start` lặp (Key Insight #6, phase-01.md).
 *
 * `cancelled`: StrictMode (dev) mount effect hai lần; F5/điều hướng nhanh cũng có thể
 * bỏ effect trước khi request đầu về. Cờ này bỏ response của lần chạy đã huỷ — an
 * toàn vì `practice_start_attempt` là `INSERT … ON CONFLICT` (Key Insight #3).
 */
import { useCallback, useEffect, useState } from 'react'
import { PracticeRejectedError, practiceStart } from './practice-api'
import { parsePracticeStepParams } from './practice-step-params'
import type { PracticeExamCard, PracticeSession as PracticeSessionData } from './practice-types'

/** Input rút gọn cho `PracticeDoingView` — thay type `Screen` (kind: 'doing') của
 *  máy trạng thái cũ (đã xoá cùng route pivot phase 01). */
export type PracticeDoingInput = {
  examTitle: string
  /** `null` = full test. */
  parts: number[] | null
  session: PracticeSessionData
}

type SessionStatus =
  /** Query của `do` không hợp lệ — nơi gọi tự điều hướng về trang đề (xem `practice-exam-do.tsx`). */
  | { status: 'invalid' }
  | { status: 'starting' }
  | { status: 'ready'; input: PracticeDoingInput }
  | { status: 'error'; message: string }

export type UsePracticeStartSessionResult = SessionStatus & { retry: () => void }

export function usePracticeStartSession(
  identityToken: string,
  exam: PracticeExamCard,
  search: string,
): UsePracticeStartSessionResult {
  const [status, setStatus] = useState<SessionStatus>({ status: 'starting' })
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    const parsed = parsePracticeStepParams(new URLSearchParams(search), exam.parts)
    if (!parsed.ok) {
      setStatus({ status: 'invalid' })
      return
    }
    const { parts, timer } = parsed.value

    let cancelled = false
    setStatus({ status: 'starting' })

    practiceStart(
      identityToken,
      parts === null
        ? { examId: exam.id, scope: 'full' }
        : { examId: exam.id, scope: 'part', parts, ...(timer !== null ? { selfTimerSeconds: timer } : {}) },
    )
      .then((session) => {
        if (cancelled) return
        setStatus({ status: 'ready', input: { examTitle: exam.title, parts, session } })
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setStatus({
          status: 'error',
          message:
            err instanceof PracticeRejectedError ? err.message : 'Không bắt đầu được lượt luyện tập này. Thử lại.',
        })
      })

    return () => {
      cancelled = true
    }
  }, [identityToken, exam, search, reloadKey])

  const retry = useCallback(() => setReloadKey((k) => k + 1), [])

  return { ...status, retry }
}
