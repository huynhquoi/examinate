/**
 * Máy trạng thái của `/dictation`, tách khỏi route (cùng tiền lệ `use-practice-flow.ts`).
 *
 * Phase 02 (tag hub): hub (tag + tìm + phân trang) KHÔNG còn quản lý ở đây — chuyển
 * hẳn sang `usePracticeHubPage({ listeningOnly: true })` gọi TRỰC TIẾP ở
 * `routes/dictation.tsx` (cùng kiến trúc `routes/practice.tsx`), vì hub giờ là dữ
 * liệu MỘT TRANG server-side, không phải danh sách tĩnh hook này giữ hộ nữa. Hook ở
 * đây chỉ còn lo: đề đang xem (từ URL `/dictation/:examId` hoặc do bấm thẻ), tải
 * đoạn (`dictationStart`), làm bài + nộp (phase 04), và điều hướng
 * `groups ↔ doing ↔ result`.
 *
 * [Red Team #1] 403 của `practiceExamDetail`/`dictationStart` LÚC MOUNT (đọc
 * `initialExamId` từ URL) = token định danh CHẾT — xử lý DUY NHẤT: quên token rồi
 * `window.location.assign('/')`. 403 của `dictationStart` lúc CHỌN đề (bước
 * `selectExam`) KHÔNG BAO GIỜ có nghĩa đó (phase 02: mọi 4xx khác → `PracticeRejectedError`)
 * — hiện message NGUYÊN VĂN tại chỗ, KHÔNG đụng token, KHÔNG reload, KHÔNG thử lại.
 *
 * [Red Team #12] Lệch có chủ đích với `/practice` (nơi đó phục hồi 403 TẠI CHỖ,
 * không reload) — route này không sở hữu form nhập tên (`RequireIdentity` sở
 * hữu), dựng thêm state/context chỉ để tại-chỗ-hoá một nhánh hiếm là phí. Đừng
 * "sửa cho giống" ở đây (phase-03.md, Key Insights).
 *
 * Bug 2 (KI8): `refreshAudioUrls` tách sang `use-dictation-audio-refresh.ts` (giữ
 * file này dưới 200 dòng) — đọc doc-comment ở đó để biết vì sao mỗi đề chỉ làm
 * mới TỐI ĐA một lần trong phiên.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useSubmitGuard } from '@/hooks/use-submit-guard'
import { parseMarkedText } from '@/lib/dictation/marked-text'
import { IdentityExpiredError, PracticeRejectedError } from '@/features/practice/practice-api'
import { practiceExamDetail } from '@/features/practice/practice-exam-api'
import type { PracticeExamCard } from '@/features/practice/practice-types'
import { forgetIdentityToken, readIdentityToken } from '@/features/practice/practice-identity-store'
import { dictationStart, dictationSubmit } from './dictation-api'
import type { DictationGroup, DictationResult } from './dictation-types'
import { useDictationAudioRefresh } from './use-dictation-audio-refresh'

/** Cùng hình dạng thẻ đề của `/practice` (phase 02) — hub giờ dùng CHUNG một
 * `practice-hub`, `listeningOnly: true` đã đảm bảo `hasListening === true`. */
export type DictationExamCard = PracticeExamCard

type ExamContext = { examId: string; examTitle: string; groups: DictationGroup[] }

export type Screen =
  | { kind: 'hub' }
  /** Đang tải đoạn của một đề vừa chọn (bấm thẻ, hoặc deep-link `/dictation/:examId`). */
  | { kind: 'loading' }
  | ({ kind: 'groups' } & ExamContext)
  | ({ kind: 'doing'; group: DictationGroup; answers: Record<number, string>; startedAt: number } & ExamContext)
  | ({ kind: 'result'; group: DictationGroup; result: DictationResult } & ExamContext)
  | {
      kind: 'error'
      message: string
      /** `false` cho `PracticeRejectedError` (đề chưa mở luyện tập — thử lại vẫn ra
       * đúng lỗi đó). `true` cho lỗi mạng/5xx. */
      retryable: boolean
    }

export function useDictationFlow(initialExamId?: string) {
  const [screen, setScreen] = useState<Screen>(initialExamId !== undefined ? { kind: 'loading' } : { kind: 'hub' })
  const [identityToken, setIdentityToken] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)

  /**
   * Chặn double-click bắn hai lời gọi cùng lúc trước khi React kịp commit
   * `disabled` — cùng bẫy `useSubmitGuard` đã tránh ở luồng luyện tập. Dùng CHUNG
   * cho cả tải đoạn LẪN nộp bài — hai thao tác không bao giờ xảy ra đồng thời trên
   * cùng một màn hình.
   */
  const guard = useSubmitGuard()

  const retryRef = useRef<(() => void) | null>(null)

  const openGroups = useCallback(
    (token: string, examId: string, examTitle: string) => {
      void guard.run(async () => {
        try {
          const groups = await dictationStart(token, examId)
          setScreen({ kind: 'groups', examId, examTitle, groups })
        } catch (err) {
          if (err instanceof PracticeRejectedError) {
            setScreen({ kind: 'error', message: err.message, retryable: false })
            return
          }
          retryRef.current = () => openGroups(token, examId, examTitle)
          setScreen({
            kind: 'error',
            message: 'Không mở được luyện nghe cho đề này. Kiểm tra mạng rồi thử lại.',
            retryable: true,
          })
        }
      })
    },
    [guard.run],
  )

  // Mount: đọc token; nếu URL có `initialExamId` (deep-link `/dictation/:examId`),
  // tải trực tiếp đề đó qua `practice-exam?action=detail` (Key Insight #2 — KHÔNG
  // dò trong một trang hub cụ thể nào, vì hub giờ phân trang). Không tìm/không mở
  // được luyện tập cho đề đó → rơi về hub, KHÔNG báo lỗi (URL gõ sai, hoặc GV vừa ẩn).
  useEffect(() => {
    const token = readIdentityToken()
    if (token === null) {
      // `RequireIdentity` đảm bảo luôn có token — nhánh này chỉ chạm tới nếu
      // token bị xoá ở tab khác đúng lúc `/dictation` mount.
      window.location.assign('/')
      return
    }
    setIdentityToken(token)

    if (initialExamId === undefined) {
      setScreen({ kind: 'hub' })
      return
    }

    // Route không remount khi đổi `:examId` → response của deep-link cũ về muộn
    // không được đè state của deep-link mới (cùng mẫu `use-practice-exam-page.ts`).
    let cancelled = false
    setScreen({ kind: 'loading' })
    practiceExamDetail(token, initialExamId)
      .then((exam) => dictationStart(token, exam.id).then((groups) => ({ exam, groups })))
      .then(({ exam, groups }) => {
        if (!cancelled) setScreen({ kind: 'groups', examId: exam.id, examTitle: exam.title, groups })
      })
      .catch((err: unknown) => {
        if (cancelled) return
        if (err instanceof IdentityExpiredError) {
          forgetIdentityToken()
          window.location.assign('/')
          return
        }
        setScreen({ kind: 'hub' })
      })
    return () => {
      cancelled = true
    }
  }, [initialExamId])

  const selectExam = useCallback(
    (examId: string, examTitle: string) => {
      if (identityToken === null) return
      setScreen({ kind: 'loading' })
      openGroups(identityToken, examId, examTitle)
    },
    [identityToken, openGroups],
  )

  const selectGroup = useCallback((current: Extract<Screen, { kind: 'groups' }>, group: DictationGroup) => {
    setSubmitError(null)
    setScreen({ ...current, kind: 'doing', group, answers: {}, startedAt: Date.now() })
  }, [])

  const setAnswer = useCallback((index: number, value: string) => {
    setScreen((prev) => {
      if (prev.kind !== 'doing') return prev
      return { ...prev, answers: { ...prev.answers, [index]: value } }
    })
  }, [])

  /** Nộp bài — server chấm lại từ đầu, KHÔNG tin điểm client tự tính (nếu có). */
  const submit = useCallback(() => {
    void guard.run(async () => {
      if (screen.kind !== 'doing' || identityToken === null) return
      setSubmitError(null)

      const blankCount = parseMarkedText(screen.group.markedText).filter((t) => t.kind === 'blank').length
      const answers = Array.from({ length: blankCount }, (_, i) => screen.answers[i] ?? '')
      const durationSeconds = Math.max(0, Math.round((Date.now() - screen.startedAt) / 1000))

      try {
        const result = await dictationSubmit(identityToken, {
          examId: screen.examId,
          groupId: screen.group.id,
          answers,
          blankCount,
          durationSeconds,
        })
        setScreen({
          kind: 'result',
          examId: screen.examId,
          examTitle: screen.examTitle,
          groups: screen.groups,
          group: screen.group,
          result,
        })
      } catch (err) {
        setSubmitError(err instanceof PracticeRejectedError ? err.message : 'Nộp bài thất bại. Kiểm tra mạng rồi thử lại.')
      }
    })
  }, [screen, identityToken, guard.run])

  /** "Làm lại" — lượt MỚI, cùng bộ ô (markedText không đổi), ô nhập về trống. */
  const retryGroup = useCallback((current: Extract<Screen, { kind: 'result' }>) => {
    setSubmitError(null)
    setScreen({
      kind: 'doing',
      examId: current.examId,
      examTitle: current.examTitle,
      groups: current.groups,
      group: current.group,
      answers: {},
      startedAt: Date.now(),
    })
  }, [])

  const backToGroups = useCallback((current: Extract<Screen, { kind: 'doing' } | { kind: 'result' }>) => {
    setSubmitError(null)
    setScreen({ kind: 'groups', examId: current.examId, examTitle: current.examTitle, groups: current.groups })
  }, [])

  const backToHub = useCallback(() => {
    setScreen({ kind: 'hub' })
  }, [])

  const retry = useCallback(() => {
    retryRef.current?.()
  }, [])

  const refreshAudioUrls = useDictationAudioRefresh(identityToken, setScreen)

  return {
    screen,
    identityToken,
    pending: guard.pending,
    submitError,
    selectExam,
    selectGroup,
    setAnswer,
    submit,
    retryGroup,
    backToGroups,
    backToHub,
    retry,
    refreshAudioUrls,
  }
}
