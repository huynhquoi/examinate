/**
 * Máy trạng thái của `/dictation`, tách khỏi route (cùng tiền lệ `use-practice-flow.ts`).
 * 5 nhánh: `loading → hub → groups → doing`, cộng `error` dùng chung cho lỗi ở
 * bước tải hub lẫn bước mở một đề — phân biệt bằng `origin`.
 *
 * [Red Team #1] 403 của `practiceHub` (bước mount) = token định danh CHẾT — xử lý
 * DUY NHẤT: quên token rồi `window.location.assign('/')`. 403 của `dictationStart`
 * (bước chọn đề) KHÔNG BAO GIỜ có nghĩa đó (phase 02: mọi 4xx → `PracticeRejectedError`)
 * — hiện message NGUYÊN VĂN tại chỗ, KHÔNG đụng token, KHÔNG reload, KHÔNG thử lại.
 *
 * [Red Team #12] Lệch có chủ đích với `/practice` (nơi đó phục hồi 403 TẠI CHỖ,
 * không reload) — route này không sở hữu form nhập tên (`RequireIdentity` sở
 * hữu), dựng thêm state/context chỉ để tại-chỗ-hoá một nhánh hiếm là phí. Đừng
 * "sửa cho giống" ở đây (phase-03.md, Key Insights).
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useSubmitGuard } from '@/hooks/use-submit-guard'
import { IdentityExpiredError, practiceHub, PracticeRejectedError } from '@/features/practice/practice-api'
import { forgetIdentityToken, readIdentityToken } from '@/features/practice/practice-identity-store'
import { dictationStart } from './dictation-api'
import type { DictationGroup } from './dictation-types'

export type DictationExamCard = { id: string; title: string }

export type Screen =
  | { kind: 'loading' }
  | { kind: 'hub'; exams: DictationExamCard[] }
  | { kind: 'groups'; exams: DictationExamCard[]; examId: string; examTitle: string; groups: DictationGroup[] }
  | {
      kind: 'doing'
      exams: DictationExamCard[]
      examId: string
      examTitle: string
      groups: DictationGroup[]
      group: DictationGroup
    }
  | {
      kind: 'error'
      message: string
      /** `'hub'` = hỏng lúc tải danh sách đề (chưa có gì để "quay lại"). `'exam'` =
       * hỏng lúc mở một đề cụ thể (còn danh sách đề đã tải để quay lại). */
      origin: 'hub' | 'exam'
      /** `false` cho `PracticeRejectedError` (đề chưa mở luyện tập — thử lại vẫn ra
       * đúng lỗi đó). `true` cho lỗi mạng/5xx. */
      retryable: boolean
    }

export function useDictationFlow(initialExamId?: string) {
  const [screen, setScreen] = useState<Screen>({ kind: 'loading' })
  const [identityToken, setIdentityToken] = useState<string | null>(null)

  // Ref, KHÔNG dep (cùng lý do `usePracticeIdentity`) — đổi đề trên URL không
  // được làm effect mount chạy lại.
  const initialExamIdRef = useRef(initialExamId)
  useEffect(() => {
    initialExamIdRef.current = initialExamId
  }, [initialExamId])

  const lastExamsRef = useRef<DictationExamCard[]>([])
  const retryRef = useRef<(() => void) | null>(null)

  /**
   * Chặn double-click bắn hai lời gọi `dictationStart` cùng lúc trước khi React
   * kịp commit `disabled` — cùng bẫy `useSubmitGuard` đã tránh ở luồng luyện tập.
   * CHỈ bọc `dictationStart` (bước chọn đề) — KHÔNG bọc `practiceHub` (bước tải
   * hub, không phải nút bấm nào cần disable khi đang chạy).
   */
  const guard = useSubmitGuard()

  // `openGroups`/`loadHub` gọi lẫn nhau qua ref, không tự gọi tên chính mình —
  // tránh phụ thuộc vòng giữa hai `useCallback`.
  type OpenGroupsFn = (token: string, exams: DictationExamCard[], examId: string, examTitle: string) => void
  const openGroupsRef = useRef<OpenGroupsFn>(() => {})
  const loadHubRef = useRef<(token: string, wantedExamId?: string) => void>(() => {})

  const openGroups = useCallback(
    (token: string, exams: DictationExamCard[], examId: string, examTitle: string) => {
      void guard.run(async () => {
        try {
          const groups = await dictationStart(token, examId)
          setScreen({ kind: 'groups', exams, examId, examTitle, groups })
        } catch (err) {
          lastExamsRef.current = exams
          if (err instanceof PracticeRejectedError) {
            setScreen({ kind: 'error', message: err.message, origin: 'exam', retryable: false })
            return
          }
          retryRef.current = () => openGroupsRef.current(token, exams, examId, examTitle)
          setScreen({
            kind: 'error',
            message: 'Không mở được luyện nghe cho đề này. Kiểm tra mạng rồi thử lại.',
            origin: 'exam',
            retryable: true,
          })
        }
      })
    },
    [guard.run],
  )
  openGroupsRef.current = openGroups

  const loadHub = useCallback((token: string, wantedExamId?: string) => {
    practiceHub(token)
      .then((hub) => {
        const exams = hub.exams
          .filter((e) => e.hasListening)
          .map((e) => ({ id: e.id, title: e.title }))
        lastExamsRef.current = exams
        const target = wantedExamId !== undefined ? exams.find((e) => e.id === wantedExamId) : undefined
        if (target) {
          openGroupsRef.current(token, exams, target.id, target.title)
        } else {
          setScreen({ kind: 'hub', exams })
        }
      })
      .catch((err: unknown) => {
        if (err instanceof IdentityExpiredError) {
          forgetIdentityToken()
          window.location.assign('/')
          return
        }
        retryRef.current = () => loadHubRef.current(token, wantedExamId)
        setScreen({
          kind: 'error',
          message: 'Không tải được danh sách đề. Kiểm tra mạng rồi thử lại.',
          origin: 'hub',
          retryable: true,
        })
      })
  }, [])
  loadHubRef.current = loadHub

  useEffect(() => {
    const token = readIdentityToken()
    if (token === null) {
      // `RequireIdentity` đảm bảo luôn có token — nhánh này chỉ chạm tới nếu
      // token bị xoá ở tab khác đúng lúc `/dictation` mount.
      window.location.assign('/')
      return
    }
    setIdentityToken(token)
    loadHub(token, initialExamIdRef.current)
  }, [loadHub])

  const selectExam = useCallback(
    (exams: DictationExamCard[], examId: string) => {
      if (identityToken === null) return
      const examTitle = exams.find((e) => e.id === examId)?.title ?? ''
      setScreen({ kind: 'loading' })
      openGroups(identityToken, exams, examId, examTitle)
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
    setScreen({ kind: 'hub', exams: lastExamsRef.current })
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
    pending: guard.pending,
    selectExam,
    selectGroup,
    backToGroups,
    backToHub,
    retry,
    refreshAudioUrls,
  }
}
