/**
 * Xử lý 403 ĐƠN NGHĨA (token định danh chết) DÙNG CHUNG cho hub + trang đề (phase
 * 02, Key Insight #8) — tách ra khỏi `use-practice-identity.ts` cũ (nay đã xoá, cùng
 * máy trạng thái `detail → picking → doing → review` — phase 01 thay bằng route lồng
 * nhau) vì cả `use-practice-hub-page.ts` lẫn `use-practice-exam-page.ts` đều cần
 * đúng một hành vi này.
 *
 * HÀNH VI Y CŨ: token chết → xoá token, hiện `IdentifyForm` TẠI CHỖ (không
 * `navigate`, không reload) — nơi gọi tự quyết định render `IdentifyForm` khi
 * `token === null`. Sau khi định danh lại thành công, `token` đổi giá trị — nơi gọi
 * (qua `useEffect` phụ thuộc `token`) tự tải lại dữ liệu, hook này không tự gọi lại
 * bất kỳ request nào.
 *
 * KHÁC `use-identity-gate.ts` (gate của TOÀN BỘ shell `/`, chỉ hỏi "có token trong
 * localStorage hay chưa", không biết token còn sống hay đã chết): hook ở đây xử lý
 * đúng nhánh "token CÓ nhưng server từ chối" — bổ sung `reportExpired()` để nơi gọi
 * báo lại khi một request 403.
 */
import { useCallback, useRef, useState } from 'react'
import { useSubmitGuard } from '@/hooks/use-submit-guard'
import { practiceJoin, PracticeRejectedError } from './practice-api'
import { forgetIdentityToken, readIdentityToken, saveIdentityToken } from './practice-identity-store'

export type IdentityExpiry = {
  /** `null` = cần định danh lại (mount không có token, hoặc vừa `reportExpired()`). */
  token: string | null
  /** Gọi khi một request trả 403 đơn nghĩa (`IdentityExpiredError`). */
  reportExpired: () => void
  submitName: (name: string) => void
  submitting: boolean
  rejected: string | null
  failed: string | null
  /** Thử lại lời gọi `practiceJoin` bằng tên vừa gõ, sau lỗi mạng/5xx (không phải 4xx). */
  retry: () => void
}

export function useIdentityExpiry(): IdentityExpiry {
  const [token, setToken] = useState<string | null>(() => readIdentityToken())
  const guard = useSubmitGuard()
  const [rejected, setRejected] = useState<string | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const lastNameRef = useRef<string | null>(null)

  const reportExpired = useCallback(() => {
    forgetIdentityToken()
    setToken(null)
  }, [])

  const join = useCallback((name: string) => {
    lastNameRef.current = name
    setRejected(null)
    setFailed(null)
    void guard.run(async () => {
      try {
        const { identityToken } = await practiceJoin(name)
        saveIdentityToken(identityToken)
        setToken(identityToken)
      } catch (err) {
        if (err instanceof PracticeRejectedError) {
          setRejected(err.message)
          return
        }
        setFailed('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.')
      }
    })
  }, [guard.run])

  const submitName = useCallback((name: string) => join(name), [join])

  const retry = useCallback(() => {
    const name = lastNameRef.current
    if (name === null) return
    join(name)
  }, [join])

  return { token, reportExpired, submitName, submitting: guard.pending, rejected, failed, retry }
}
