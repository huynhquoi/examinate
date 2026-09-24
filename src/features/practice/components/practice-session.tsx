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
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useSubmitGuard } from '@/hooks/use-submit-guard'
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
  /** Từ lúc màn `doing` mount tới lúc nộp — tính ở `practice-doing-view.tsx` (phase 03). */
  getDurationSeconds: () => number
  /** Có ít nhất một câu đã chọn — cho `beforeunload` ở route cha. */
  onDirtyChange: (dirty: boolean) => void
  onSubmitted: (result: PracticeResult) => void
}

export function PracticeSessionView({
  identityToken,
  examTitle,
  parts,
  session,
  getDurationSeconds,
  onDirtyChange,
  onSubmitted,
}: Props) {
  const [answers, setAnswers] = useState<AnswerMap>({})
  const guard = useSubmitGuard()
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
   * Chống nộp hai lần qua `useSubmitGuard` — đồng hồ hết giờ gọi `doSubmit()` TRỰC
   * TIẾP bên dưới, bỏ qua cả nút. Thiếu guard này thì hết giờ đúng lúc học sinh bấm
   * Nộp là gửi hai request `practice-submit` cùng lúc.
   */
  const doSubmit = useCallback(async () => {
    setSubmitError(null)
    try {
      const result = await practiceSubmit(
        identityToken,
        session.practiceAttemptId,
        answers,
        getDurationSeconds(),
      )
      onSubmitted(result)
    } catch (err) {
      setSubmitError(
        err instanceof PracticeRejectedError
          ? err.message
          : 'Chưa nộp được bài. Kiểm tra kết nối rồi thử lại.',
      )
    }
  }, [answers, getDurationSeconds, identityToken, onSubmitted, session.practiceAttemptId])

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
    session.timeLimitSeconds !== null ? session.timeLimitSeconds - elapsedSeconds : null

  // Hết giờ → tự nộp. KHÔNG khoá cứng — cùng tinh thần clamp-không-reject của §7.
  const autoSubmittedRef = useRef(false)
  useEffect(() => {
    if (remaining === null || remaining > 0 || autoSubmittedRef.current) return
    autoSubmittedRef.current = true
    void guard.run(doSubmit)
  }, [remaining, doSubmit, guard.run])

  const onSelect = useCallback((questionId: string, option: AnswerOption) => {
    setAnswers((prev) => ({ ...prev, [questionId]: option }))
  }, [])

  const warning = remaining !== null && remaining <= COUNTDOWN_WARNING_SECONDS

  return (
    // `text-base`: nội dung câu hỏi luyện tập giữ 16px như màn thi thật, không tụt theo
    // `body { text-sm }` mới của toàn app (phase 01, Quyết định đã chốt Q1).
    <div className="min-h-[50vh] w-full text-base">
      <header className="bg-background/95 border-border sticky top-0 z-10 space-y-2 border-b p-3 backdrop-blur sm:p-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="truncate text-sm font-semibold">{examTitle}</p>
              <Badge variant="reading">Part {parts.join(', ')}</Badge>
            </div>
            <p className="text-muted-foreground text-sm">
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

          <Button type="button" onClick={() => void guard.run(doSubmit)} disabled={guard.pending}>
            {guard.pending ? 'Đang nộp…' : 'Nộp bài'}
          </Button>
        </div>

        <div className="bg-muted h-1.5 w-full overflow-hidden rounded-full">
          <div
            className="bg-accent-pink-soft-border h-full rounded-full transition-all"
            style={{ width: `${totalCount > 0 ? (answeredCount / totalCount) * 100 : 0}%` }}
          />
        </div>
      </header>

      {submitError !== null && (
        <p className="bg-destructive/10 text-destructive mt-3 rounded-lg p-3 text-sm">
          {submitError}
        </p>
      )}

      <div className="w-full space-y-4 p-3 sm:p-4">
        {session.groups.map((g) => (
          <QuestionGroup
            key={g.id}
            group={g}
            questions={questionsByGroup.get(g.id) ?? []}
            answers={answers}
            onSelect={onSelect}
          />
        ))}
      </div>
    </div>
  )
}
