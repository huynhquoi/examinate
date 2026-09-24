/**
 * Luyện CHỈ part Nghe (1-4), 1 hoặc nhiều part đã chọn — audio liền mạch (server đã
 * lọc + nối đúng thứ tự các đoạn thuộc những part này), native controls ẨN HẲN,
 * không tua không tạm dừng. Nộp bài sống ngay trong file này (khác Đọc/mixed: chỉ
 * Nghe thì không có "phase kế tiếp" nào để trôi sang).
 *
 * Lớp phát audio (preload, đóng dấu `startedAtMs`, giữ group cuối sau khi hết băng)
 * nằm ở `use-listening-playback.ts`; phần UI phát-audio dùng chung với
 * `practice-two-phase-session.tsx` nằm ở `listening-playback-view.tsx`.
 *
 * KHÔNG bộ phát hiện nghẽn mạng, KHÔNG báo nghẽn lên server, KHÔNG đồng hồ neo
 * server (phase-04.md Key Insights): không có điểm vào sổ, không có mốc server để
 * neo, và không có gì để bù giờ.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useSubmitGuard } from '@/hooks/use-submit-guard'
import type { AnswerMap, AnswerOption } from '@/features/exam/answer-storage'
import { PracticeRejectedError, practiceSubmit } from '../practice-api'
import type { PracticeResult, PracticeSession as PracticeSessionData } from '../practice-types'
import { useListeningPlayback } from '../use-listening-playback'
import { ListeningPlaybackView } from './listening-playback-view'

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

export function PracticeListening({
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

  const playback = useListeningPlayback(session.audioSegments)

  const questionsByGroup = useMemo(() => {
    const map = new Map<string, typeof session.questions>()
    for (const q of session.questions) {
      const list = map.get(q.group_id)
      if (list) list.push(q)
      else map.set(q.group_id, [q])
    }
    return map
  }, [session.questions])

  const currentGroup = useMemo(
    () => session.groups.find((g) => g.id === playback.displayGroupId) ?? null,
    [session.groups, playback.displayGroupId],
  )

  const onSelect = useCallback((questionId: string, option: AnswerOption) => {
    setAnswers((prev) => ({ ...prev, [questionId]: option }))
  }, [])

  /** Chống nộp hai lần qua `useSubmitGuard`, cùng khuôn `practice-session.tsx`. */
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

  return (
    // `text-base`: nội dung câu hỏi luyện tập giữ 16px như màn thi thật, không tụt theo
    // `body { text-sm }` mới của toàn app (phase 01, Quyết định đã chốt Q1).
    <div className="min-h-[50vh] w-full text-base">
      <header className="bg-background/95 border-border sticky top-0 z-10 flex flex-wrap items-center gap-x-4 gap-y-2 border-b p-3 backdrop-blur sm:p-4">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate text-sm font-semibold">{examTitle}</p>
            <Badge variant="listening">Part {parts.join(', ')}</Badge>
          </div>
          {playback.started && (
            <p className="text-muted-foreground text-sm">
              {playback.finished ? 'Đã nghe hết — sẵn sàng nộp bài' : 'Đang phát…'}
            </p>
          )}
        </div>

        {playback.started && playback.finished && (
          <Button type="button" onClick={() => void guard.run(doSubmit)} disabled={guard.pending}>
            {guard.pending ? 'Đang nộp…' : 'Nộp bài'}
          </Button>
        )}
      </header>

      {submitError !== null && (
        <p className="bg-destructive/10 text-destructive mt-3 rounded-lg p-3 text-sm">
          {submitError}
        </p>
      )}

      <div className="w-full space-y-4 p-3 sm:p-4">
        <ListeningPlaybackView
          playback={playback}
          waitingTitle={`Sẵn sàng luyện Part ${parts.join(', ')}?`}
          group={currentGroup}
          questions={currentGroup ? (questionsByGroup.get(currentGroup.id) ?? []) : []}
          answers={answers}
          onSelect={onSelect}
        />
      </div>
    </div>
  )
}
