/**
 * Guard mọi route `/teacher/*`. CLAUDE.md NEVER #8 — không có route public nào
 * ngoài `/t/:token`.
 *
 * ─── `loading` KHÔNG PHẢI `signed-out` ──────────────────────────────────────
 *
 * `getSession()` là async dù nó chỉ đọc localStorage. Gộp `loading` vào
 * `signed-out` thì GV vừa F5 đã bị đá ra trang login, rồi session đọc xong lại đá
 * về — nháy một vòng vô nghĩa mỗi lần tải trang.
 *
 * Guard này là lớp TIỆN DỤNG, không phải lớp bảo mật: hàng rào thật là RLS
 * (`created_by = auth.uid()`, phase 02). Kể cả khi ai đó vượt được guard này thì
 * không có session hợp lệ vẫn không đọc được hàng nào — `rls-teacher-policies.sql`
 * kiểm điều đó.
 */
import { Navigate } from 'react-router-dom'
import { useTeacherSession } from './use-teacher-session'

export function RequireAuth({ children }: { children: React.ReactNode }) {
  const session = useTeacherSession()

  if (session.status === 'loading') {
    return (
      <div className="flex min-h-svh items-center justify-center p-6">
        <p className="text-sm text-muted-foreground">Đang kiểm tra đăng nhập…</p>
      </div>
    )
  }

  if (session.status === 'signed-out') {
    return <Navigate to="/teacher/login" replace />
  }

  return <>{children}</>
}
