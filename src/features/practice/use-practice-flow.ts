/**
 * Máy trạng thái của `/practice/:examId` (phase 02, reshape) — tách khỏi route để
 * route chỉ còn JSX (cùng tiền lệ `use-exam-editor.ts` / `use-answer-store.ts`).
 *
 * TRƯỚC phase 02: hook này còn ôm cả `loading/identify/hub/exam-detail` (gọi
 * `usePracticeIdentity` để tải hub, tìm đề trong danh sách). SAU: hub đã tách hẳn ra
 * `routes/practice.tsx` + `use-practice-hub-page.ts`, và MỘT đề tải trực tiếp qua
 * `use-practice-exam-page.ts` (Key Insight #2 — không dò trong hub nữa). Hook này
 * giờ CHỈ còn ba màn `picking → doing → review`, khởi tạo từ `exam` ĐÃ TẢI XONG do
 * cha (`routes/practice-exam.tsx`) truyền vào — logic của ba màn này GIỮ NGUYÊN
 * (Risk Assessment, phase-02.md: "chỉ đổi điểm vào/ra"), nên `PartPicker` /
 * `PracticeDoingView` / `PracticeReview` không đổi một dòng nào.
 *
 * `parts: number[] | null` — `null` nghĩa là full test (`scope: 'full'`), mảng
 * nghĩa là 1 HOẶC NHIỀU part tự chọn, trộn Nghe+Đọc tự do.
 */
import { useCallback, useEffect, useState } from 'react'
import { useSubmitGuard } from '@/hooks/use-submit-guard'
import { PracticeRejectedError, practiceStart } from './practice-api'
import type { PracticeExamCard, PracticeResult, PracticeSession as PracticeSessionData } from './practice-types'

export type Screen =
  /** Màn chọn part/full test của đề (`exam` truyền từ cha) — trang đề tự vẽ header/tab. */
  | { kind: 'detail' }
  | {
      kind: 'picking'
      examId: string
      examTitle: string
      /** `null` = full test. */
      parts: number[] | null
      error: string | null
    }
  | { kind: 'doing'; examId: string; examTitle: string; parts: number[] | null; session: PracticeSessionData }
  | { kind: 'review'; examId: string; examTitle: string; parts: number[] | null; result: PracticeResult }

export function usePracticeFlow(exam: PracticeExamCard, identityToken: string) {
  const [screen, setScreen] = useState<Screen>({ kind: 'detail' })
  const guard = useSubmitGuard()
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

  const pickParts = useCallback(
    (parts: number[] | null) =>
      setScreen({ kind: 'picking', examId: exam.id, examTitle: exam.title, parts, error: null }),
    [exam.id, exam.title],
  )

  /** Quay lại `detail` — đã ở đúng trang đề, không cần điều hướng gì thêm. */
  const cancelPicking = useCallback(() => setScreen({ kind: 'detail' }), [])

  /**
   * Chặn double-click/double-Enter bắn hai lời gọi `practice_start_attempt` cùng
   * lúc — qua `useSubmitGuard`, dùng chung MỘT guard cho cả `startPractice` lẫn
   * `startDirect` (cùng thao tác `practiceStart`, không nên chạy song song).
   */
  const startPractice = useCallback(
    (parts: number[] | null, selfTimerSeconds: number | null) => {
      void guard.run(async () => {
        try {
          const session = await practiceStart(
            identityToken,
            parts === null
              ? { examId: exam.id, scope: 'full' }
              : {
                  examId: exam.id,
                  scope: 'part',
                  parts,
                  ...(selfTimerSeconds !== null ? { selfTimerSeconds } : {}),
                },
          )
          setSessionDirty(false)
          setScreen({ kind: 'doing', examId: exam.id, examTitle: exam.title, parts, session })
        } catch (err) {
          const message =
            err instanceof PracticeRejectedError
              ? err.message
              : 'Không bắt đầu được lượt luyện tập này. Thử lại.'
          setScreen({ kind: 'picking', examId: exam.id, examTitle: exam.title, parts, error: message })
        }
      })
    },
    [guard.run, identityToken, exam.id, exam.title],
  )

  /**
   * Vào thẳng lượt làm bài, KHÔNG qua `picking` — `parts: null` là full test. Hai
   * chỗ gọi: (1) "Luyện lại" từ màn hình xem lại (mọi scope), (2) nút "Bắt đầu full
   * test" ở `ExamInfoTab` (phase 03: full test bỏ hẳn `PartPicker` — không có ô nào
   * để chọn, "Bắt đầu" ở đó không khác gì "Luyện lại" xét theo hành vi gọi RPC).
   * Lỗi thì lặng lẽ về `detail` (không hiện thông báo) — cùng hành vi cũ của "Luyện
   * lại", chấp nhận được vì hiếm khi xảy ra (mạng lỗi) và bấm lại là xong.
   */
  const startDirect = useCallback(
    (parts: number[] | null) => {
      void guard.run(async () => {
        try {
          const session = await practiceStart(
            identityToken,
            parts === null ? { examId: exam.id, scope: 'full' } : { examId: exam.id, scope: 'part', parts },
          )
          setSessionDirty(false)
          setScreen({ kind: 'doing', examId: exam.id, examTitle: exam.title, parts, session })
        } catch {
          setScreen({ kind: 'detail' })
        }
      })
    },
    [guard.run, identityToken, exam.id, exam.title],
  )

  const backToDetail = useCallback(() => setScreen({ kind: 'detail' }), [])

  const onSubmitted = useCallback((current: Extract<Screen, { kind: 'doing' }>, result: PracticeResult) => {
    setSessionDirty(false)
    setScreen({ kind: 'review', examId: current.examId, examTitle: current.examTitle, parts: current.parts, result })
  }, [])

  return {
    screen,
    starting: guard.pending,
    pickParts,
    cancelPicking,
    startPractice,
    startDirect,
    backToDetail,
    setSessionDirty,
    onSubmitted,
  }
}
