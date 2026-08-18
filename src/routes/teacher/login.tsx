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
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { supabase } from '@/lib/supabase-client'
import { useTeacherSession } from '@/features/teacher/use-teacher-session'
import { useSubmitGuard } from '@/hooks/use-submit-guard'

export function TeacherLogin() {
  const session = useTeacherSession()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const guard = useSubmitGuard()

  // Đã đăng nhập mà vào lại /login → đi tiếp, không bắt đăng nhập hai lần.
  if (session.status === 'signed-in') return <Navigate to="/teacher/exams" replace />

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    await guard.run(async () => {
      const { error: authError } = await supabase.auth.signInWithPassword({ email, password })
      if (authError) {
        // Không phân biệt "email không tồn tại" với "sai mật khẩu" — phân biệt là cho
        // người dò biết email nào có thật.
        setError('Email hoặc mật khẩu không đúng.')
        return
      }
      navigate('/teacher/exams', { replace: true })
    })
  }

  return (
    <div className="flex min-h-svh items-center justify-center p-6">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-lg">Đăng nhập giáo viên</CardTitle>
          <CardDescription>
            Học sinh không cần đăng nhập — các em vào bằng link riêng.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="teacher-email">Email</Label>
              <Input
                id="teacher-email"
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="teacher-password">Mật khẩu</Label>
              <Input
                id="teacher-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            {error !== null && (
              <p className="rounded-lg bg-destructive/10 p-4 text-sm text-destructive">{error}</p>
            )}

            <Button type="submit" disabled={guard.pending} className="w-full">
              {guard.pending ? 'Đang đăng nhập…' : 'Đăng nhập'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
