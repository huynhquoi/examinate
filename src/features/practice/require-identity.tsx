/**
 * Gate định danh cho toàn bộ shell học sinh (`/`). Chưa có token → hiện
 * `IdentifyForm` toàn màn hình, không sidebar. Có token → render `children`
 * (`PracticeShell`).
 *
 * ─── VÌ SAO KHÔNG `<Navigate>` ──────────────────────────────────────────────
 * `RequireAuth` đá về `/teacher/login` vì trang đó tồn tại. Bên học sinh không
 * có trang login, và ĐỪNG tạo một trang như vậy: thêm một route không auth nữa
 * là thêm bề mặt cho CLAUDE.md NEVER #8 mà không đổi lấy gì. Form nằm ngay
 * trong gate, toàn màn hình — chưa định danh thì chưa có gì để chọn trong
 * sidebar.
 *
 * ─── VÌ SAO GATE KHÔNG CÓ TRẠNG THÁI `loading` ──────────────────────────────
 * `useIdentityGate` khởi tạo `token` bằng lazy initializer đọc localStorage
 * ĐỒNG BỘ — không có nháy nào để che, khác `RequireAuth` (`getSession()` async).
 *
 * ─── VÌ SAO `/practice` VẪN GIỮ FORM NHẬP TÊN RIÊNG CỦA NÓ ──────────────────
 * Gate ở đây chỉ biết "có token trong localStorage", KHÔNG biết token còn sống
 * hay đã chết. Khi `practiceHub`/`practice-exam` trả 403 giữa chừng (GV xoá em
 * khỏi roster), `use-identity-expiry.ts` quên token rồi hiện form NỘI BỘ của
 * hub/trang đề NGAY — đường đó phải giữ nguyên. "Dọn" hai form nhập tên còn một,
 * tưởng là thừa, sẽ khoá học sinh có token chết ra ngoài vĩnh viễn (xem
 * `use-identity-expiry.ts`, `practice-identity-store.ts`).
 */
import type { ReactNode } from 'react'
import { IdentifyForm } from './components/identify-form'
import { useIdentityGate } from './use-identity-gate'

function Centered({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-svh items-center justify-center p-6">
      <div className="w-full max-w-md">{children}</div>
    </div>
  )
}

export function RequireIdentity({ children }: { children: ReactNode }) {
  const gate = useIdentityGate()

  if (gate.token === null) {
    return (
      <Centered>
        <IdentifyForm
          onSubmit={gate.submitName}
          submitting={gate.submitting}
          rejected={gate.rejected}
          failed={gate.failed}
          onRetry={gate.retry}
        />
      </Centered>
    )
  }

  return <>{children}</>
}
