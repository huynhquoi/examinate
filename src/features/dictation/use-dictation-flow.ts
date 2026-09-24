/**
 * Máy trạng thái của `/dictation`, tách khỏi route (cùng tiền lệ `use-practice-flow.ts`).
 *
 * Phase 02 (tag hub): hub (tag + tìm + phân trang) KHÔNG còn quản lý ở đây — chuyển
 * hẳn sang `usePracticeHubPage({ listeningOnly: true })` gọi TRỰC TIẾP ở
 * `routes/dictation.tsx` (cùng kiến trúc `routes/practice.tsx`), vì hub giờ là dữ
 * liệu MỘT TRANG server-side, không phải danh sách tĩnh hook này giữ hộ nữa. Hook ở
 * đây chỉ còn lo: đề đang xem (từ URL `/dictation/:examId` hoặc do bấm thẻ), tải
 * đoạn (`dictationStart`), và điều hướng `groups ↔ doing`.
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
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useSubmitGuard } from '@/hooks/use-submit-guard'
import { IdentityExpiredError, PracticeRejectedError } from '@/features/practice/practice-api'
import { practiceExamDetail } from '@/features/practice/practice-exam-api'
import type { PracticeExamCard } from '@/features/practice/practice-types'
import { forgetIdentityToken, readIdentityToken } from '@/features/practice/practice-identity-store'
import { dictationStart } from './dictation-api'
import type { DictationGroup } from './dictation-types'

/** Cùng hình dạng thẻ đề của `/practice` (phase 02) — hub giờ dùng CHUNG một
 * `practice-hub`, `listeningOnly: true` đã đảm bảo `hasListening === true`. */
export type DictationExamCard = PracticeExamCard

export type Screen =
  | { kind: 'hub' }
  /** Đang tải đoạn của một đề vừa chọn (bấm thẻ, hoặc deep-link `/dictation/:examId`). */
  | { kind: 'loading' }
  | { kind: 'groups'; examId: string; examTitle: string; groups: DictationGroup[] }
  | { kind: 'doing'; examId: string; examTitle: string; groups: DictationGroup[]; group: DictationGroup }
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

  /**
   * Chặn double-click bắn hai lời gọi `dictationStart` cùng lúc trước khi React
   * kịp commit `disabled` — cùng bẫy `useSubmitGuard` đã tránh ở luồng luyện tập.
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

    setScreen({ kind: 'loading' })
    practiceExamDetail(token, initialExamId)
      .then((exam) => dictationStart(token, exam.id).then((groups) => ({ exam, groups })))
      .then(({ exam, groups }) => setScreen({ kind: 'groups', examId: exam.id, examTitle: exam.title, groups }))
      .catch((err: unknown) => {
        if (err instanceof IdentityExpiredError) {
          forgetIdentityToken()
          window.location.assign('/')
          return
        }
        setScreen({ kind: 'hub' })
      })
  }, [initialExamId])

  const selectExam = useCallback(
    (examId: string, examTitle: string) => {
      if (identityToken === null) return
      setScreen({ kind: 'loading' })
      openGroups(identityToken, examId, examTitle)
    },
    [identityToken, openGroups],
  )

  const selectGroup = useCallback(
    (current: Extract<Screen, { kind: 'groups' }>, group: DictationGroup) => {
      setScreen({ ...current, kind: 'doing', group })
    },
    [],
  )

  const backToGroups = useCallback((current: Extract<Screen, { kind: 'doing' }>) => {
    setScreen({ ...current, kind: 'groups' })
  }, [])

  const backToHub = useCallback(() => {
    setScreen({ kind: 'hub' })
  }, [])

  const retry = useCallback(() => {
    retryRef.current?.()
  }, [])

  // [Red Team #14] Signed URL audio hết hạn (TTL 3 giờ) khi tab để mở lâu — gọi
  // lại `dictationStart` lấy URL mới, cập nhật `groups`/`group` TẠI CHỖ, không
  // nhảy màn. Lỗi ở đây im lặng — transcript vẫn điền được dù mất nút phát.
  const refreshAudioUrls = useCallback(
    (examId: string) => {
      if (identityToken === null) return
      dictationStart(identityToken, examId)
        .then((freshGroups) => {
          setScreen((prev) => {
            if (prev.kind === 'groups' && prev.examId === examId) {
              return { ...prev, groups: freshGroups }
            }
            if (prev.kind === 'doing' && prev.examId === examId) {
              const freshGroup = freshGroups.find((g) => g.id === prev.group.id) ?? prev.group
              return { ...prev, groups: freshGroups, group: freshGroup }
            }
            return prev
          })
        })
        .catch(() => {
          // Không cứu được lần hai trong cùng phiên — im lặng, xem doc-comment trên.
        })
    },
    [identityToken],
  )

  return {
    screen,
    identityToken,
    pending: guard.pending,
    selectExam,
    selectGroup,
    backToGroups,
    backToHub,
    retry,
    refreshAudioUrls,
  }
}
