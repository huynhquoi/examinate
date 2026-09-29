/**
 * Tải đề + danh sách đoạn cho layout `/dictation/:examId` (`routes/dictation-exam.tsx`,
 * phase 02 — route lồng nhau). TÁCH khỏi hook trạng thái cũ của `/dictation` (ĐÃ XOÁ):
 * hook đó ôm cả hub lẫn máy trạng thái `groups ↔ doing ↔ result` trong một `Screen`;
 * giờ mỗi tầng có route + hook riêng (xem "Architecture", phase-02.md) — hook này CHỈ
 * còn lo tải MỘT đề theo `examId` trên URL.
 *
 * [Red Team #1] 403 của `practiceExamDetail`/`dictationStart` LÚC MOUNT (đọc `examId`
 * từ URL) = token định danh CHẾT — xử lý DUY NHẤT: quên token rồi
 * `window.location.assign('/')`. 403 của `dictationStart` (bước SAU `detail`) KHÔNG
 * BAO GIỜ có nghĩa đó (mọi 4xx khác → `PracticeRejectedError`) — hiện message NGUYÊN
 * VĂN ở màn lỗi của layout, KHÔNG đụng token, KHÔNG tự thử lại.
 *
 * [Red Team #12] Lệch có chủ đích với `/practice` (nơi đó phục hồi 403 TẠI CHỖ, không
 * reload) — route này không sở hữu form nhập tên (`RequireIdentity` sở hữu), dựng
 * thêm state/context chỉ để tại-chỗ-hoá một nhánh hiếm là phí. Giữ NGUYÊN hành vi cũ
 * (hook trạng thái trước phase 02), đừng "sửa cho giống" `/practice` ở đây.
 *
 * `detail` lỗi vì lý do KHÁC token chết (URL gõ sai, GV vừa ẩn đề) → rơi thẳng về hub
 * qua `navigate('/dictation', { replace: true })`, KHÔNG hiện màn lỗi — hành vi giữ
 * nguyên từ trước, chỉ đổi từ `setScreen({kind:'hub'})` thành điều hướng thật (route
 * con giờ có URL riêng, không còn là một nhánh trong cùng component).
 */
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { IdentityExpiredError, PracticeRejectedError } from '@/features/practice/practice-api'
import { practiceExamDetail } from '@/features/practice/practice-exam-api'
import { forgetIdentityToken, readIdentityToken } from '@/features/practice/practice-identity-store'
import { dictationStart } from './dictation-api'
import type { DictationGroup } from './dictation-types'
import { useDictationAudioRefresh } from './use-dictation-audio-refresh'

export type DictationExamState =
  | { status: 'loading' }
  | { status: 'ready' }
  | {
      status: 'error'
      message: string
      /** `false` cho `PracticeRejectedError` (đề chưa mở luyện tập) — thử lại vẫn ra
       * đúng lỗi đó. `true` cho lỗi mạng/5xx. */
      retryable: boolean
    }

export function useDictationExam(examId: string) {
  const navigate = useNavigate()
  const [state, setState] = useState<DictationExamState>({ status: 'loading' })
  const [examTitle, setExamTitle] = useState('')
  const [groups, setGroups] = useState<DictationGroup[]>([])
  const [identityToken, setIdentityToken] = useState<string | null>(null)
  /** Tăng để chạy lại effect tải (nút "Thử lại" sau lỗi mạng của `dictation-start`). */
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    const token = readIdentityToken()
    if (token === null) {
      // `RequireIdentity` đảm bảo luôn có token — nhánh này chỉ chạm tới nếu token
      // bị xoá ở tab khác đúng lúc `/dictation/:examId` mount.
      window.location.assign('/')
      return
    }
    setIdentityToken(token)

    // Route không remount khi đổi `:examId` (SPA push từ hub) → response của deep-link
    // cũ về muộn không được đè state của deep-link mới.
    let cancelled = false
    setState({ status: 'loading' })

    practiceExamDetail(token, examId).then(
      (exam) =>
        dictationStart(token, exam.id).then(
          (freshGroups) => {
            if (cancelled) return
            setExamTitle(exam.title)
            setGroups(freshGroups)
            setState({ status: 'ready' })
          },
          (err: unknown) => {
            if (cancelled) return
            setState(
              err instanceof PracticeRejectedError
                ? { status: 'error', message: err.message, retryable: false }
                : {
                    status: 'error',
                    message: 'Không mở được luyện nghe cho đề này. Kiểm tra mạng rồi thử lại.',
                    retryable: true,
                  },
            )
          },
        ),
      (err: unknown) => {
        if (cancelled) return
        if (err instanceof IdentityExpiredError) {
          forgetIdentityToken()
          window.location.assign('/')
          return
        }
        navigate('/dictation', { replace: true })
      },
    )
    return () => {
      cancelled = true
    }
  }, [examId, reloadKey, navigate])

  const retry = useCallback(() => {
    setReloadKey((k) => k + 1)
  }, [])

  const refreshAudioUrls = useDictationAudioRefresh(identityToken, setGroups)

  return { state, examTitle, groups, identityToken, retry, refreshAudioUrls }
}
