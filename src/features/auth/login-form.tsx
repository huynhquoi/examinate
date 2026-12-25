import { useState } from 'react'
import { AlertCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useSubmitGuard } from '@/hooks/use-submit-guard'
import { supabase } from '@/lib/supabase-client'
import { GoogleButton } from './google-button'
import { isInAppBrowser } from './in-app-browser'

const GOOGLE_ENABLED = import.meta.env.VITE_GOOGLE_LOGIN_ENABLED === '1'

const isRejectedLogin = (status: number | undefined) => status === 400 || status === 422

export function LoginForm({ notice, keepsWork = false }: { notice: string | null; keepsWork?: boolean }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(notice)
  const guard = useSubmitGuard()
  const embedded = isInAppBrowser(navigator.userAgent)

  const withPassword = () =>
    guard.run(async () => {
      setError(null)
      const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
      if (!authError) return
      if (authError.status === 429) setError('Đăng nhập quá nhiều lần. Đợi vài phút rồi thử lại.')
      // One message for both cases, so the form never reveals which emails have an account.
      else if (isRejectedLogin(authError.status)) setError('Email hoặc mật khẩu không đúng.')
      else setError('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.')
    })

  const withGoogle = () =>
    guard.run(async () => {
      setError(null)
      const { error: authError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin },
      })
      if (authError) setError('Không mở được đăng nhập Google. Thử lại.')
    })

  return (
    <Card>
      <CardHeader>
        <CardTitle>Đăng nhập</CardTitle>
        <CardDescription>Dùng tài khoản giáo viên đã cấp cho bạn.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {error !== null && (
          <div role="alert" className="bg-destructive/10 text-destructive flex items-start gap-2 rounded-lg p-4 text-sm">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <p>{error}</p>
          </div>
        )}

        {keepsWork && (
          <p className="bg-muted rounded-lg p-4 text-sm">
            Bài đang làm vẫn còn, đừng tải lại trang này.
            {GOOGLE_ENABLED && (
              <>
                {' '}
                Dùng Google thì{' '}
                <a href="/" target="_blank" rel="noreferrer" className="text-primary font-medium underline">
                  đăng nhập ở tab mới
                </a>{' '}
                rồi quay lại đây.
              </>
            )}
          </p>
        )}

        {/* Google leaves the page, which would drop the kept answers. */}
        {GOOGLE_ENABLED && !keepsWork && (
          <>
            {embedded ? (
              <p className="bg-muted rounded-lg p-4 text-sm">
                Mở trang này bằng Chrome hoặc Safari để đăng nhập bằng Google.
              </p>
            ) : (
              <GoogleButton onClick={() => void withGoogle()} disabled={guard.pending} />
            )}
            <div className="text-muted-foreground flex items-center gap-3 text-xs">
              <span className="bg-border h-px flex-1" />
              hoặc
              <span className="bg-border h-px flex-1" />
            </div>
          </>
        )}

        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            void withPassword()
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="login-email">Email</Label>
            <Input
              id="login-email"
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="login-password">Mật khẩu</Label>
            <Input
              id="login-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <Button type="submit" disabled={guard.pending} className="w-full">
            {guard.pending ? 'Đang đăng nhập…' : 'Đăng nhập'}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
