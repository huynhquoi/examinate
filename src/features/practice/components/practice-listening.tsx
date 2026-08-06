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
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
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
  /** Có ít nhất một câu đã chọn — cho `beforeunload` ở route cha. */
  onDirtyChange: (dirty: boolean) => void
  onSubmitted: (result: PracticeResult) => void
}

export function PracticeListening({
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

  /** Chống nộp hai lần bằng ref, cùng khuôn `practice-session.tsx`. */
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

  return (
    <div className="min-h-svh">
      <header className="bg-background/95 border-border sticky top-0 z-10 flex flex-wrap items-center gap-x-4 gap-y-2 border-b p-3 backdrop-blur sm:p-4">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">
            {examTitle} · Part {parts.join(', ')}
          </p>
          {playback.started && (
            <p className="text-muted-foreground text-xs">
              {playback.finished ? 'Đã nghe hết — sẵn sàng nộp bài' : 'Đang phát…'}
            </p>
          )}
        </div>

        {playback.started && playback.finished && (
          <button
            type="button"
            onClick={() => void doSubmit()}
            disabled={submitting}
            className="bg-primary text-primary-foreground rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50"
          >
            {submitting ? 'Đang nộp…' : 'Nộp bài'}
          </button>
        )}
      </header>

      {submitError !== null && (
        <p className="bg-destructive/10 text-destructive mx-auto mt-3 max-w-[90vw] rounded-lg p-3 text-sm">
          {submitError}
        </p>
      )}

      <main className="mx-auto max-w-[90vw] space-y-4 p-3 sm:p-4">
        <ListeningPlaybackView
          playback={playback}
          waitingTitle={`Sẵn sàng luyện Part ${parts.join(', ')}?`}
          group={currentGroup}
          questions={currentGroup ? (questionsByGroup.get(currentGroup.id) ?? []) : []}
          answers={answers}
          onSelect={onSelect}
        />
      </main>
    </div>
  )
}
