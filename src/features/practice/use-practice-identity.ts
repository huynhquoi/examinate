/**
 * Nhánh định danh của `/practice`, tách khỏi `use-practice-flow.ts` để giữ cả hai
 * file dưới 200 dòng. `screen`/`setScreen` vẫn là state DUY NHẤT, sống ở
 * `usePracticeFlow` — hook này chỉ nhận `setScreen` để chuyển màn hình khi cần,
 * không tự giữ một bản `Screen` thứ hai (hai nguồn sự thật là hai nguồn sẽ lệch).
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { IdentityExpiredError, practiceHub, practiceJoin, PracticeRejectedError } from './practice-api'
import { forgetIdentityToken, readIdentityToken, saveIdentityToken } from './practice-identity-store'
import type { Screen } from './use-practice-flow'

export function usePracticeIdentity(
  setScreen: (screen: Screen) => void,
  /** `examId` từ URL `/practice/:examId` (nếu có) — vào thẳng exam-detail của đề đó
   * sau khi hub tải xong, thay vì luôn dừng ở lưới. Không tìm thấy trong hub (đề đã
   * bị tắt luyện tập, hoặc URL gõ sai) → rơi về lưới, không báo lỗi gì thêm. */
  initialExamId?: string,
) {
  const [identityToken, setIdentityToken] = useState<string | null>(null)
  const [identifySubmitting, setIdentifySubmitting] = useState(false)
  const [identifyRejected, setIdentifyRejected] = useState<string | null>(null)
  const [identifyFailed, setIdentifyFailed] = useState<string | null>(null)

  // Ref, KHÔNG phải dep của `loadHub`: đổi đề trên URL (hub → exam-detail của đề
  // khác) không được làm `loadHub` đổi identity — bằng không effect mount dưới đây
  // (dep `[loadHub]`) chạy lại mỗi lần đổi đề, gọi lại `practiceHub` vô ích và có
  // thể đè lên state đang có. `loadHub` chỉ cần đọc giá trị MỚI NHẤT lúc nó THỰC SỰ
  // chạy (mount / retry / sau khi nhập tên), không phải lúc định nghĩa lại.
  const initialExamIdRef = useRef(initialExamId)
  useEffect(() => {
    initialExamIdRef.current = initialExamId
  }, [initialExamId])

  const loadHub = useCallback(
    (token: string) => {
      practiceHub(token)
        .then((hub) => {
          const wanted = initialExamIdRef.current
          const target = wanted !== undefined && hub.exams.some((e) => e.id === wanted)
          setScreen(target ? { kind: 'exam-detail', hub, examId: wanted! } : { kind: 'hub', hub })
        })
        .catch((err: unknown) => {
          if (err instanceof IdentityExpiredError) {
            // 403 = token chết (rác, hoặc GV đã xoá em này khỏi roster). MỘT bước:
            // quên token rồi hiện lại form nhập tên NGAY — không phải hai bước.
            forgetIdentityToken()
            setIdentityToken(null)
            setScreen({ kind: 'identify' })
            return
          }
          // Sự cố khác (mạng, 5xx). Form nhập tên vẫn là bước duy nhất trang có —
          // gửi lại là thử lại được ngay, không cần một màn hình lỗi riêng.
          setIdentifyFailed('Không tải được danh sách đề. Kiểm tra mạng rồi thử lại.')
          setScreen({ kind: 'identify' })
        })
    },
    [setScreen],
  )

  // Mount: có token đã nhớ → vào thẳng hub, KHÔNG hỏi tên lại.
  useEffect(() => {
    const saved = readIdentityToken()
    if (saved === null) {
      setScreen({ kind: 'identify' })
      return
    }
    setIdentityToken(saved)
    loadHub(saved)
  }, [loadHub])

  /**
   * "Thử lại" trên màn hình `identify` khi `loadHub` lỗi mạng/5xx (không phải 403).
   * `identityToken` VẪN còn hợp lệ ở nhánh này (chỉ 403 mới xoá nó) — thử lại đúng
   * là gọi lại `loadHub`, KHÔNG phải submit form tên rỗng (nút "Thử lại" nằm trong
   * form nhưng không nên đi qua `onSubmit` — xem `identify-form.tsx`).
   */
  const retryHub = useCallback(() => {
    if (identityToken === null) return
    setIdentifyFailed(null)
    loadHub(identityToken)
  }, [identityToken, loadHub])

  const submitName = useCallback(
    (name: string) => {
      setIdentifySubmitting(true)
      setIdentifyRejected(null)
      setIdentifyFailed(null)
      practiceJoin(name)
        .then(({ identityToken: token }) => {
          saveIdentityToken(token)
          setIdentityToken(token)
          setIdentifySubmitting(false)
          setScreen({ kind: 'loading' })
          loadHub(token)
        })
        .catch((err: unknown) => {
          setIdentifySubmitting(false)
          if (err instanceof PracticeRejectedError) {
            setIdentifyRejected(err.message)
            return
          }
          setIdentifyFailed('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.')
        })
    },
    [loadHub, setScreen],
  )

  return {
    identityToken,
    identifySubmitting,
    identifyRejected,
    identifyFailed,
    loadHub,
    retryHub,
    submitName,
  }
}
