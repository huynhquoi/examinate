/**
 * Hai-phase Nghe → Đọc, dùng CHUNG cho "Full test" (7 part) VÀ lựa chọn NHIỀU part
 * tự do trộn Nghe+Đọc — nộp MỘT LẦN, không snapshot giữa chừng, không `sync-answers`,
 * không clamp (phase-04.md, quyết định #3). Khác biệt duy nhất giữa hai ca nằm ở
 * `scopeLabel`/`listeningCeilingSeconds`/`readingLimitSeconds`/`totalLimitSeconds` do
 * caller truyền vào (`practice-doing-view.tsx`) — xem `use-two-phase-session.ts`.
 *
 * Máy hai-phase nằm ở `use-two-phase-session.ts`; lớp phát audio nằm ở
 * `use-listening-playback.ts` — tách ra để file này ở dưới 200 dòng.
 *
 * ── ẨN PART CỦA PHASE KIA LÀ LUẬT HIỂN THỊ, KHÔNG PHẢI HÀNG RÀO ──────────────
 * `practice-start` gửi CẢ payload (mọi part đã chọn) trong MỘT lần — khác bài thi
 * thật (server lọc theo phase, `_shared/exam-sections.ts`). Một học sinh mở DevTools
 * đọc được phần Đọc trong lúc phần Nghe đang chạy. ĐÃ CHẤP NHẬN: không có điểm vào
 * sổ, không có công bằng giữa các em phải giữ; sửa đúng nghĩa là dựng lại máy trạng
 * thái theo-phase phía server cho luyện tập — đúng thứ quyết định #3 của phase 03 đã
 * bỏ. Nên ở đây CHỈ ẩn UI (chỉ render đúng một phase tại một thời điểm), không lọc
 * lại dữ liệu — lọc lại không đóng thêm gì vì dữ liệu đã nằm ở client.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useSubmitGuard } from '@/hooks/use-submit-guard'
import type { AnswerMap, AnswerOption } from '@/features/exam/answer-storage'
import { QuestionGroup } from '@/features/exam/components/question-group'
import { COUNTDOWN_WARNING_SECONDS, formatCountdown } from '@/features/exam/timer-math'
import { READING_PARTS } from '@/lib/toeic-constants'
import { cn } from '@/lib/utils'
import { PracticeRejectedError, practiceSubmit } from '../practice-api'
import type { PracticeResult, PracticeSession as PracticeSessionData } from '../practice-types'
import { useTwoPhaseSession } from '../use-two-phase-session'
import { useListeningPlayback } from '../use-listening-playback'
import { ListeningPlaybackView } from './listening-playback-view'

const READING = new Set<number>(READING_PARTS)

type Props = {
  identityToken: string
  examTitle: string
  /** "Full test" hoặc mô tả các part đã chọn (vd "Part 2, 5") — hiện ở header. */
  scopeLabel: string
  listeningCeilingSeconds: number
  readingLimitSeconds: number | null
  /** Khác `null` → full test: đồng hồ CHUNG cả hai phase (phase 03). */
  totalLimitSeconds: number | null
  session: PracticeSessionData
  /** Từ lúc màn `doing` mount tới lúc nộp — tính MỘT lần ở `practice-doing-view.tsx`. */
  getDurationSeconds: () => number
  /** Có ít nhất một câu đã chọn — cho `beforeunload` ở route cha. */
  onDirtyChange: (dirty: boolean) => void
  onSubmitted: (result: PracticeResult) => void
}

export function PracticeTwoPhaseSession({
  identityToken,
  examTitle,
  scopeLabel,
  listeningCeilingSeconds,
  readingLimitSeconds,
  totalLimitSeconds,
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

  const onSelect = useCallback((questionId: string, option: AnswerOption) => {
    setAnswers((prev) => ({ ...prev, [questionId]: option }))
  }, [])

  const questionsByGroup = useMemo(() => {
    const map = new Map<string, typeof session.questions>()
    for (const q of session.questions) {
      const list = map.get(q.group_id)
      if (list) list.push(q)
      else map.set(q.group_id, [q])
    }
    return map
  }, [session.questions])

  /** Chống nộp hai lần qua `useSubmitGuard`, cùng khuôn `practice-session.tsx`/`practice-listening.tsx`. */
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

  const listening = useListeningPlayback(session.audioSegments)
  const currentListeningGroup = useMemo(
    () => session.groups.find((g) => g.id === listening.displayGroupId) ?? null,
    [session.groups, listening.displayGroupId],
  )

  const onTimeUp = useCallback(() => void guard.run(doSubmit), [doSubmit, guard.run])
  const { phase, remaining } = useTwoPhaseSession(
    listeningCeilingSeconds,
    readingLimitSeconds,
    totalLimitSeconds,
    session.audioSegments.length > 0,
    listening,
    onTimeUp,
  )

  const readingGroups = useMemo(() => session.groups.filter((g) => READING.has(g.part)), [session.groups])
  const readingQuestions = useMemo(
    () => session.questions.filter((q) => READING.has(q.part)),
    [session.questions],
  )
  const answeredReadingCount = readingQuestions.filter((q) => answers[q.id] !== undefined).length

  const warning = remaining !== null && remaining <= COUNTDOWN_WARNING_SECONDS

  return (
    // `text-base`: giữ câu hỏi luyện tập 16px như màn thi thật (phase 01, Q1).
    <div className="min-h-[50vh] w-full text-base">
      <header className="bg-background/95 border-border sticky top-0 z-10 space-y-2 border-b p-3 backdrop-blur sm:p-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="truncate text-sm font-semibold">
                {examTitle} · {scopeLabel}
              </p>
              <Badge variant={phase === 'listening' ? 'listening' : 'reading'}>
                {phase === 'listening' ? 'Phần Nghe' : 'Phần Đọc'}
              </Badge>
            </div>
            {phase === 'reading' && (
              <p className="text-muted-foreground text-sm">
                {answeredReadingCount}/{readingQuestions.length} câu
              </p>
            )}
          </div>

          {/* Full test: hiện SUỐT cả hai phase. Mixed part: chỉ ở phase Đọc (xem hook). */}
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

          {phase === 'reading' && (
            <Button type="button" onClick={() => void guard.run(doSubmit)} disabled={guard.pending}>
              {guard.pending ? 'Đang nộp…' : 'Nộp bài'}
            </Button>
          )}
        </div>

        {phase === 'reading' && (
          <div className="bg-muted h-1.5 w-full overflow-hidden rounded-full">
            <div
              className="bg-accent-pink-soft-border h-full rounded-full transition-all"
              style={{
                width: `${
                  readingQuestions.length > 0
                    ? (answeredReadingCount / readingQuestions.length) * 100
                    : 0
                }%`,
              }}
            />
          </div>
        )}
      </header>

      {submitError !== null && (
        <p className="bg-destructive/10 text-destructive mt-3 rounded-lg p-3 text-sm">
          {submitError}
        </p>
      )}

      <div className="w-full space-y-4 p-3 sm:p-4">
        {/* Chỉ một khối JSX được render tại một thời điểm — xem doc-comment đầu file. */}
        {phase === 'listening' && (
          <ListeningPlaybackView
            playback={listening}
            waitingTitle="Sẵn sàng bắt đầu phần Nghe?"
            group={currentListeningGroup}
            questions={
              currentListeningGroup ? (questionsByGroup.get(currentListeningGroup.id) ?? []) : []
            }
            answers={answers}
            onSelect={onSelect}
          />
        )}

        {phase === 'reading' &&
          readingGroups.map((g) => (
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
