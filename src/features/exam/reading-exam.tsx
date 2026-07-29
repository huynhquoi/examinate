/**
 * Màn hình làm bài Reading (Part 5–7).
 *
 * Điều phối: store ↔ sync ↔ timer ↔ render. Cơ chế lưu ở đây dùng lại NGUYÊN VẸN
 * cho Listening ở phase 07 — đừng nhét logic riêng của Reading vào các hook.
 */
import { useCallback, useMemo, useRef, useState } from 'react'
import { READING_PARTS } from '@/lib/toeic-constants'
import type { AnswerOption } from './answer-storage'
import { SubmitNotDeployedError, submitAttempt } from './exam-api'
import type { ExamSession } from './exam-types'
import { ExamHeader } from './components/exam-header'
import { QuestionGroup } from './components/question-group'
import { QuestionNavigator } from './components/question-navigator'
import { SubmitConfirm } from './components/submit-confirm'
import { useAnswerStore } from './use-answer-store'
import { useAnswerSync } from './use-answer-sync'
import { useExamTimer } from './use-exam-timer'

const READING = new Set<number>(READING_PARTS)

type Props = {
  token: string
  session: ExamSession
  onSubmitted: () => void
}

export function ReadingExam({ token, session, onSubmitted }: Props) {
  const store = useAnswerStore(session.attemptId, session.savedAnswers)
  const sync = useAnswerSync(token, store)

  const [confirming, setConfirming] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  // Câu Reading, và group tương ứng. Lọc ở client vì payload chứa cả 200 câu —
  // phase 07 sẽ dùng phần Listening từ cùng payload đó.
  const questions = useMemo(
    () => session.questions.filter((q) => READING.has(q.part)),
    [session.questions],
  )
  const groups = useMemo(
    () => session.groups.filter((g) => READING.has(g.part)),
    [session.groups],
  )
  const questionsByGroup = useMemo(() => {
    const map = new Map<string, typeof questions>()
    for (const q of questions) {
      const list = map.get(q.group_id)
      if (list) list.push(q)
      else map.set(q.group_id, [q])
    }
    return map
  }, [questions])

  const answeredCount = questions.filter((q) => store.answers[q.id] !== undefined).length

  // ── Nộp bài ───────────────────────────────────────────────────────────────
  /**
   * Chống nộp hai lần. `submitting` (state) KHÔNG đủ: nó chỉ làm nút `disabled`
   * sau khi React render lại. Đồng hồ hết giờ gọi `doSubmit()` TRỰC TIẾP, bỏ qua
   * cả hộp xác nhận lẫn cái nút — nên một cú bấm "Nộp bài" trùng đúng giây hết giờ
   * cho hai lần chạy song song. Ref thì thấy ngay trong cùng tick.
   */
  const submittingRef = useRef(false)

  const doSubmit = useCallback(async () => {
    if (submittingRef.current) return
    submittingRef.current = true
    setSubmitting(true)
    setSubmitError(null)

    // Đẩy snapshot cuối TRƯỚC khi gọi submit. Ngược thứ tự thì server chốt bài
    // trong khi câu vừa chọn còn nằm ở localStorage.
    const flushed = await sync.flush()
    if (!flushed) {
      submittingRef.current = false
      setSubmitting(false)
      setSubmitError(
        'Chưa gửi được bài lên máy chủ. Kiểm tra kết nối rồi thử lại — ' +
          'đáp án của bạn vẫn được giữ trên máy.',
      )
      return
    }

    try {
      await submitAttempt(token)
      // Chỉ dọn localStorage KHI server đã chốt. Dọn sớm là mất bài nếu submit lỗi.
      store.clear()
      onSubmitted()
    } catch (err) {
      if (err instanceof SubmitNotDeployedError) {
        // Nói đúng sự thật: bài đã lên server an toàn, chỉ việc chốt là chưa có.
        // Báo thành công giả ở đây sẽ làm học sinh đóng máy khi bài chưa chốt.
        setSubmitError(
          'Bài của bạn ĐÃ được lưu lên máy chủ, nhưng chức năng nộp bài chưa được ' +
            'triển khai (phase 06). Báo giáo viên để được chấm.',
        )
      } else {
        setSubmitError(err instanceof Error ? err.message : 'Nộp bài thất bại.')
      }
      // Mở lại cờ CHỈ ở nhánh lỗi — nộp thành công thì màn hình đã chuyển,
      // không có lý do gì cho phép bấm lần nữa.
      submittingRef.current = false
    } finally {
      setSubmitting(false)
    }
  }, [onSubmitted, store, sync, token])

  /**
   * Hết giờ → tự nộp.
   *
   * Server VẪN NHẬN submit muộn và clamp theo `server_synced_at` (§7), nên đồng hồ
   * client lệch vài giây không làm ai mất bài. Tự nộp chỉ để học sinh rời máy giữa
   * giờ vẫn được chốt.
   */
  const timer = useExamTimer(session.timing.readingDeadline, session.timing.serverNow, () => {
    void doSubmit()
  })

  // ── Điều hướng tới câu ────────────────────────────────────────────────────
  const questionRefs = useRef(new Map<number, HTMLElement>())
  const registerRef = useCallback((questionNo: number, el: HTMLElement | null) => {
    if (el) questionRefs.current.set(questionNo, el)
    else questionRefs.current.delete(questionNo)
  }, [])
  const jumpTo = useCallback((questionNo: number) => {
    questionRefs.current.get(questionNo)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [])

  const onSelect = useCallback(
    (questionId: string, option: AnswerOption) => store.select(questionId, option),
    [store],
  )

  return (
    <div className="min-h-svh">
      <ExamHeader
        title={session.exam.title}
        secondsRemaining={timer.secondsRemaining}
        syncStatus={sync.status}
        lastSyncedAt={sync.lastSyncedAt}
        storageAvailable={store.storageAvailable}
        answeredCount={answeredCount}
        totalCount={questions.length}
        onSubmit={() => setConfirming(true)}
        submitting={submitting}
      />

      <div className="mx-auto grid max-w-6xl gap-6 p-3 sm:p-4 lg:grid-cols-[1fr_260px]">
        <main className="space-y-4">
          {groups.map((g) => (
            <QuestionGroup
              key={g.id}
              group={g}
              questions={questionsByGroup.get(g.id) ?? []}
              answers={store.answers}
              onSelect={onSelect}
              registerRef={registerRef}
            />
          ))}
        </main>

        <aside className="border-border bg-card h-fit rounded-xl border p-4 lg:sticky lg:top-24">
          <QuestionNavigator
            questions={questions}
            answers={store.answers}
            onJump={jumpTo}
          />
        </aside>
      </div>

      {confirming && (
        <SubmitConfirm
          unansweredCount={questions.length - answeredCount}
          onConfirm={() => void doSubmit()}
          onCancel={() => {
            setConfirming(false)
            setSubmitError(null)
          }}
          submitting={submitting}
          error={submitError}
        />
      )}
    </div>
  )
}
