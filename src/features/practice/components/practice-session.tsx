/**
 * Màn hình làm bài luyện tập — CHỈ part Đọc (5/6/7), 1 hoặc nhiều part đã chọn.
 * `session.groups`/`session.questions` đã được server lọc đúng phạm vi (§8) — file
 * này chỉ hiện những gì nhận được, không tự lọc lại theo part cụ thể nào.
 *
 * Đáp án nằm trong React state THUẦN, KHÔNG localStorage: `answer-storage.ts` tồn
 * tại để bảo vệ một phiên thi 2 tiếng có điểm vào sổ, luyện tập không có cả hai —
 * mất giữa buổi là chấp nhận được (phase-03.md, Key Insights). Chỉ import lại HAI
 * type thuần (`AnswerMap`/`AnswerOption`) từ đó, không chạm hàm nào đọc/ghi storage.
 *
 * Đồng hồ đếm từ `Date.now()` lúc mount — KHÔNG dùng hook đồng hồ của bài thi thật
 * (hook đó neo vào `timing.serverNow` + deadline server, thứ payload luyện tập cố ý
 * không có).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import type { AnswerMap, AnswerOption } from '@/features/exam/answer-storage'
import { QuestionGroup } from '@/features/exam/components/question-group'
import { COUNTDOWN_WARNING_SECONDS, formatCountdown } from '@/features/exam/timer-math'
import { PracticeRejectedError, practiceSubmit } from '../practice-api'
import type { PracticeResult, PracticeSession as PracticeSessionData } from '../practice-types'

type Props = {
  identityToken: string
  examTitle: string
  parts: number[]
  session: PracticeSessionData
  /** Có ít nhất một câu đã chọn — cho `beforeunload` ở route cha. */
  onDirtyChange: (dirty: boolean) => void
  onSubmitted: (result: PracticeResult) => void
}

export function PracticeSessionView({
  identityToken,
  examTitle,
  parts,
  session,
  onDirtyChange,
  onSubmitted,
}: Props) {
  const [answers, setAnswers] = useState<AnswerMap>({})
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  useEffect(() => {
    onDirtyChange(Object.keys(answers).length > 0)
  }, [answers, onDirtyChange])

  const questionsByGroup = useMemo(() => {
    const map = new Map<string, typeof session.questions>()
    for (const q of session.questions) {
      const list = map.get(q.group_id)
      if (list) list.push(q)
      else map.set(q.group_id, [q])
    }
    return map
  }, [session.questions])

  const answeredCount = Object.keys(answers).length
  const totalCount = session.questions.length

  /**
   * Chống nộp hai lần bằng ref, không bằng state `submitting` — đồng hồ hết giờ
   * gọi `doSubmit()` TRỰC TIẾP, bỏ qua cả nút (cùng bẫy đã trả giá ở `reading-exam.tsx`).
   */
  const submittingRef = useRef(false)
  const doSubmit = useCallback(async () => {
    if (submittingRef.current) return
    submittingRef.current = true
    setSubmitting(true)
    setSubmitError(null)
    try {
      const result = await practiceSubmit(identityToken, session.practiceAttemptId, answers)
      onSubmitted(result)
    } catch (err) {
      submittingRef.current = false
      setSubmitError(
        err instanceof PracticeRejectedError
          ? err.message
          : 'Chưa nộp được bài. Kiểm tra kết nối rồi thử lại.',
      )
    } finally {
      setSubmitting(false)
    }
  }, [answers, identityToken, onSubmitted, session.practiceAttemptId])

  // ── Đồng hồ client, đếm từ lúc mount ────────────────────────────────────────
  const startRef = useRef(Date.now())
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  useEffect(() => {
    const id = window.setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - startRef.current) / 1000))
    }, 1000)
    return () => window.clearInterval(id)
  }, [])

  const remaining =
    session.selfTimerSeconds !== null ? session.selfTimerSeconds - elapsedSeconds : null

  // Hết giờ → tự nộp. KHÔNG khoá cứng — cùng tinh thần clamp-không-reject của §7.
  const autoSubmittedRef = useRef(false)
  useEffect(() => {
    if (remaining === null || remaining > 0 || autoSubmittedRef.current) return
    autoSubmittedRef.current = true
    void doSubmit()
  }, [remaining, doSubmit])

  const onSelect = useCallback((questionId: string, option: AnswerOption) => {
    setAnswers((prev) => ({ ...prev, [questionId]: option }))
  }, [])

  const warning = remaining !== null && remaining <= COUNTDOWN_WARNING_SECONDS

  return (
    <div className="min-h-svh">
      <header className="bg-background/95 border-border sticky top-0 z-10 flex flex-wrap items-center gap-x-4 gap-y-2 border-b p-3 backdrop-blur sm:p-4">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">
            {examTitle} · Part {parts.join(', ')}
          </p>
          <p className="text-muted-foreground text-xs">
            {answeredCount}/{totalCount} câu
          </p>
        </div>

        {remaining !== null && (
          <p
            className={cn(
              'font-mono text-xl font-semibold tabular-nums',
              warning ? 'text-destructive' : 'text-muted-foreground',
            )}
          >
            {formatCountdown(remaining)}
          </p>
        )}

        <button
          type="button"
          onClick={() => void doSubmit()}
          disabled={submitting}
          className="bg-primary text-primary-foreground rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50"
        >
          {submitting ? 'Đang nộp…' : 'Nộp bài'}
        </button>
      </header>

      {submitError !== null && (
        <p className="bg-destructive/10 text-destructive mx-auto mt-3 max-w-[90vw] rounded-lg p-3 text-sm">
          {submitError}
        </p>
      )}

      <main className="mx-auto max-w-[90vw] space-y-4 p-3 sm:p-4">
        {session.groups.map((g) => (
          <QuestionGroup
            key={g.id}
            group={g}
            questions={questionsByGroup.get(g.id) ?? []}
            answers={answers}
            onSelect={onSelect}
          />
        ))}
      </main>
    </div>
  )
}
