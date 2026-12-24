import { useState } from 'react'
import { DialogFrame } from '@/components/dialog-frame'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { generatePassword } from '../generate-password'
import { useCreateTeacher } from '../use-users'
import { ErrorNote } from './error-note'
import { PasswordOnce } from './password-once'

export function TeacherCreateDialog({ onClose }: { onClose: () => void }) {
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [withPassword, setWithPassword] = useState(false)
  const [password, setPassword] = useState<string | null>(null)
  const create = useCreateTeacher()

  // The password shows only once: Escape or a stray click must not lose it.
  const locked = create.isPending || (create.isSuccess && password !== null)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (create.isPending) return
    const next = withPassword ? generatePassword() : null
    setPassword(next)
    create.mutate({ fullName: fullName.trim(), email: email.trim().toLowerCase(), password: next })
  }

  return (
    <DialogFrame open onOpenChange={(open) => !open && !locked && onClose()} title="Tạo tài khoản giáo viên">
      {create.isSuccess ? (
        <PasswordOnce name={fullName.trim()} email={email.trim().toLowerCase()} password={password} onDone={onClose} />
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="teacher-name">Họ tên</Label>
            <Input id="teacher-name" required maxLength={120} value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="teacher-email">Email đăng nhập</Label>
            <Input
              id="teacher-email"
              type="email"
              required
              autoComplete="off"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={withPassword} onChange={(e) => setWithPassword(e.target.checked)} />
            Tạo kèm mật khẩu, cho người không dùng Google
          </label>
          <ErrorNote error={create.error} fallback="Tạo thất bại." />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={create.isPending}>
              Huỷ
            </Button>
            <Button type="submit" disabled={fullName.trim() === '' || create.isPending}>
              {create.isPending ? 'Đang tạo…' : 'Tạo'}
            </Button>
          </div>
        </form>
      )}
    </DialogFrame>
  )
}
