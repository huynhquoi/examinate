/**
 * Gate NHỎ đứng trước toàn bộ shell học sinh (`/`) — chỉ hỏi "có token định danh
 * trong localStorage chưa", KHÔNG gọi `practiceHub`.
 *
 * ─── VÌ SAO KHÔNG TÁI DÙNG `usePracticeIdentity` ────────────────────────────
 * Hook đó gắn chặt `Screen` của `usePracticeFlow` với việc gọi `practiceHub` NGAY
 * sau khi có token — đúng chủ đích của `/practice`. Ép nó phục vụ hai vai (gate
 * dùng chung + nạp hub) là đổi logic của đường `/practice` đang chạy tốt, vi phạm
 * ràng buộc "chỉ refactor, không đổi logic" của phase này. Cái thật sự trùng lặp
 * chỉ là bốn bước *đọc token → hiện form → join → lưu token*, ~50 dòng. Chấp nhận
 * trùng lặp đó, đổi lấy việc `/practice` không bị chạm (xem `use-practice-identity.ts`,
 * KHÔNG được sửa file đó ở phase này).
 *
 * ─── KHÔNG CÓ `loading`, khác `useTeacherSession` ───────────────────────────
 * `readIdentityToken()` đọc localStorage ĐỒNG BỘ — khởi tạo `token` bằng lazy
 * initializer của `useState` là đủ, không có nháy nào để che. Thêm một nhánh
 * `loading` ở đây sẽ không bao giờ được quan sát, chỉ là code chết.
 *
 * ─── KHÔNG GỌI `practiceHub` ─────────────────────────────────────────────────
 * Gate chỉ lo có token hay không. Việc token còn sống hay đã chết (403 giữa
 * chừng vì GV xoá học sinh khỏi roster) là việc của `usePracticeIdentity` bên
 * trong `/practice` — xem `require-identity.tsx` để biết vì sao hai form nhập
 * tên không thừa.
 */
import { useCallback, useRef, useState } from 'react'
import { useSubmitGuard } from '@/hooks/use-submit-guard'
import { practiceJoin, PracticeRejectedError } from './practice-api'
import { readIdentityToken, saveIdentityToken } from './practice-identity-store'

export type IdentityGate = {
  /** `null` = chưa định danh. */
  token: string | null
  submitName: (name: string) => void
  /** Join lại bằng tên vừa gõ (nhánh lỗi mạng/5xx) — KHÔNG được là nút chết. */
  retry: () => void
  submitting: boolean
  /** Lỗi server đã cân nhắc (4xx) — hiện nguyên văn. */
  rejected: string | null
  /** Mạng/5xx — câu đúng là "thử lại", không phải "gõ lại tên". */
  failed: string | null
}

export function useIdentityGate(): IdentityGate {
  const [token, setToken] = useState<string | null>(() => readIdentityToken())
  const guard = useSubmitGuard()
  const [rejected, setRejected] = useState<string | null>(null)
  const [failed, setFailed] = useState<string | null>(null)

  // Tên vừa gõ, để `retry` join lại được mà không cần form giữ state riêng cho gate.
  const lastNameRef = useRef<string | null>(null)

  const join = useCallback(
    (name: string) => {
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
    },
    [guard.run],
  )

  const submitName = useCallback((name: string) => join(name), [join])

  const retry = useCallback(() => {
    const name = lastNameRef.current
    if (name === null) return
    join(name)
  }, [join])

  return { token, submitName, retry, submitting: guard.pending, rejected, failed }
}
