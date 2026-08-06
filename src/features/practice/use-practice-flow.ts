/**
 * Máy trạng thái của `/practice`, tách khỏi route để route chỉ còn JSX (cùng tiền lệ
 * `use-exam-editor.ts` / `use-answer-store.ts`).
 *
 * 4 nhánh: `identify → hub → doing → review`. `picking` (chọn part + giờ) là một
 * bước phụ NẰM TRONG nhánh `hub` — chưa có lượt luyện nào được tạo ở đó, chỉ là
 * chọn trước khi gọi `practiceStart`.
 *
 * `parts: number[] | null` ở `picking`/`doing`/`review` — `null` nghĩa là full test
 * (`scope: 'full'`), mảng nghĩa là 1 HOẶC NHIỀU part tự chọn, trộn Nghe+Đọc tự do
 * (feedback: "cho chọn nhiều part để luyện cùng lúc"). Cả hai đi chung máy trạng
 * thái này thay vì hai `Screen` kind song song.
 *
 * Nhánh `exam-detail`: hub chỉ là LƯỚI THẺ (chọn đề), bấm vào một thẻ mới sang màn
 * chọn part/full test của riêng đề đó. `cancelPicking` từ `picking` quay lại
 * `exam-detail` (đúng đề đang xem), không nhảy hẳn về lưới — ít bấm hơn khi đổi ý
 * chọn part khác cùng đề.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { PracticeRejectedError, practiceStart } from './practice-api'
import { usePracticeIdentity } from './use-practice-identity'
import type { PracticeHub as PracticeHubData, PracticeResult, PracticeSession as PracticeSessionData } from './practice-types'

export type Screen =
  | { kind: 'loading' }
  | { kind: 'identify' }
  | { kind: 'hub'; hub: PracticeHubData }
  | { kind: 'exam-detail'; hub: PracticeHubData; examId: string }
  | {
      kind: 'picking'
      hub: PracticeHubData
      examId: string
      examTitle: string
      /** `null` = full test. */
      parts: number[] | null
      error: string | null
    }
  | { kind: 'doing'; examId: string; examTitle: string; parts: number[] | null; session: PracticeSessionData }
  | { kind: 'review'; examId: string; examTitle: string; parts: number[] | null; result: PracticeResult }

export function usePracticeFlow(initialExamId?: string) {
  const [screen, setScreen] = useState<Screen>({ kind: 'loading' })
  const identity = usePracticeIdentity(setScreen, initialExamId)
  const { identityToken, loadHub } = identity
  const [starting, setStarting] = useState(false)
  /** Có ít nhất một câu đã chọn trong lượt đang làm — cho `beforeunload`. */
  const [sessionDirty, setSessionDirty] = useState(false)

  // `beforeunload` CHỈ khi đang làm dở VÀ có ít nhất một câu đã chọn. Cảnh báo
  // không kèm lối ra là bug — lối ra ở đây là "đừng reload" (phase-03.md).
  useEffect(() => {
    if (screen.kind !== 'doing' || !sessionDirty) return
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [screen.kind, sessionDirty])

  const openExamDetail = useCallback(
    (hub: PracticeHubData, examId: string) => setScreen({ kind: 'exam-detail', hub, examId }),
    [],
  )

  const closeExamDetail = useCallback((hub: PracticeHubData) => setScreen({ kind: 'hub', hub }), [])

  const pickParts = useCallback((hub: PracticeHubData, examId: string, parts: number[] | null) => {
    const examTitle = hub.exams.find((e) => e.id === examId)?.title ?? ''
    setScreen({ kind: 'picking', hub, examId, examTitle, parts, error: null })
  }, [])

  /** Quay lại `exam-detail` của ĐÚNG đề đang xem, không nhảy hẳn về lưới. */
  const cancelPicking = useCallback(
    (hub: PracticeHubData, examId: string) => setScreen({ kind: 'exam-detail', hub, examId }),
    [],
  )

  /**
   * Chặn double-click/double-Enter bắn hai lời gọi `practice_start_attempt` cùng
   * lúc trước khi React kịp commit `disabled` — cùng bẫy `submittingRef` đã tránh ở
   * `practice-session.tsx`. Không phải lỗi dữ liệu (RPC upsert theo partial unique
   * index, xem migration), chỉ là hai request thừa cùng lúc.
   */
  const startingRef = useRef(false)

  const startPractice = useCallback(
    (
      hub: PracticeHubData,
      examId: string,
      examTitle: string,
      parts: number[] | null,
      selfTimerSeconds: number | null,
    ) => {
      if (identityToken === null || startingRef.current) return
      startingRef.current = true
      setStarting(true)
      practiceStart(
        identityToken,
        parts === null
          ? { examId, scope: 'full' }
          : {
              examId,
              scope: 'part',
              parts,
              ...(selfTimerSeconds !== null ? { selfTimerSeconds } : {}),
            },
      )
        .then((session) => {
          startingRef.current = false
          setStarting(false)
          setSessionDirty(false)
          setScreen({ kind: 'doing', examId, examTitle, parts, session })
        })
        .catch((err: unknown) => {
          startingRef.current = false
          setStarting(false)
          const message =
            err instanceof PracticeRejectedError
              ? err.message
              : 'Không bắt đầu được lượt luyện tập này. Thử lại.'
          setScreen({ kind: 'picking', hub, examId, examTitle, parts, error: message })
        })
    },
    [identityToken],
  )

  /**
   * "Luyện lại" thẳng từ màn hình xem lại, không qua hub — `parts: null` là full test.
   */
  const retryParts = useCallback(
    (examId: string, examTitle: string, parts: number[] | null) => {
      if (identityToken === null || startingRef.current) return
      startingRef.current = true
      setScreen({ kind: 'loading' })
      practiceStart(
        identityToken,
        parts === null ? { examId, scope: 'full' } : { examId, scope: 'part', parts },
      )
        .then((session) => {
          startingRef.current = false
          setSessionDirty(false)
          setScreen({ kind: 'doing', examId, examTitle, parts, session })
        })
        .catch(() => {
          startingRef.current = false
          loadHub(identityToken)
        })
    },
    [identityToken, loadHub],
  )

  const backToHub = useCallback(() => {
    if (identityToken === null) return
    setScreen({ kind: 'loading' })
    loadHub(identityToken)
  }, [identityToken, loadHub])

  const onSubmitted = useCallback((current: Extract<Screen, { kind: 'doing' }>, result: PracticeResult) => {
    setSessionDirty(false)
    setScreen({ kind: 'review', examId: current.examId, examTitle: current.examTitle, parts: current.parts, result })
  }, [])

  return {
    identityToken,
    screen,
    identifySubmitting: identity.identifySubmitting,
    identifyRejected: identity.identifyRejected,
    identifyFailed: identity.identifyFailed,
    retryHub: identity.retryHub,
    starting,
    submitName: identity.submitName,
    openExamDetail,
    closeExamDetail,
    pickParts,
    cancelPicking,
    startPractice,
    retryParts,
    backToHub,
    setSessionDirty,
    onSubmitted,
  }
}
