/**
 * Đăng nhập GV. KHÔNG có nút đăng ký.
 *
 * CLAUDE.md §9: đăng ký tự do đã tắt ở `config.toml` (`[auth] enable_signup = false`).
 * Tài khoản GV được chèn tay. Một nút "Đăng ký" ở đây sẽ luôn thất bại, và tệ hơn
 * là nó ngụ ý hệ thống mở cho người lạ — trong khi cả mô hình bảo mật dựa trên việc
 * nó đóng (§12).
 */
import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase-client'
import { useTeacherSession } from '@/features/teacher/use-teacher-session'

export function TeacherLogin() {
  const session = useTeacherSession()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  // Đã đăng nhập mà vào lại /login → đi tiếp, không bắt đăng nhập hai lần.
  if (session.status === 'signed-in') return <Navigate to="/teacher/exams" replace />

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { error: authError } = await supabase.auth.signInWithPassword({ email, password })
    if (authError) {
      // Không phân biệt "email không tồn tại" với "sai mật khẩu" — phân biệt là cho
      // người dò biết email nào có thật.
      setError('Email hoặc mật khẩu không đúng.')
      setBusy(false)
      return
    }
    navigate('/teacher/exams', { replace: true })
  }

  return (
    <div className="flex min-h-svh items-center justify-center p-6">
      <form
        onSubmit={submit}
        className="border-border bg-card w-full max-w-sm space-y-4 rounded-xl border p-6"
      >
        <div>
          <h1 className="text-lg font-semibold">Đăng nhập giáo viên</h1>
          <p className="text-muted-foreground mt-1 text-xs">
            Học sinh không cần đăng nhập — các em vào bằng link riêng.
          </p>
        </div>

        <label className="block space-y-1">
          <span className="text-sm font-medium">Email</span>
          <input
            type="email"
            required
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="border-border focus-visible:ring-ring w-full rounded-lg border px-3 py-2 text-sm focus-visible:ring-2 focus-visible:outline-none"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-sm font-medium">Mật khẩu</span>
          <input
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="border-border focus-visible:ring-ring w-full rounded-lg border px-3 py-2 text-sm focus-visible:ring-2 focus-visible:outline-none"
          />
        </label>

        {error !== null && (
          <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">{error}</p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="bg-primary text-primary-foreground hover:bg-primary/90 w-full rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50"
        >
          {busy ? 'Đang đăng nhập…' : 'Đăng nhập'}
        </button>
      </form>
    </div>
  )
}
