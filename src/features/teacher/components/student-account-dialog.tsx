import { useState } from 'react'
import { DialogFrame } from '@/components/dialog-frame'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { generatePassword } from '../generate-password'
import { useSaveAccount } from '../use-students'

type Props = {
  student: { id: string; full_name: string; email: string | null }
  onClose: () => void
}

export function StudentAccountDialog({ student, onClose }: Props) {
  const hasAccount = student.email !== null
  const [email, setEmail] = useState(student.email ?? '')
  const [withPassword, setWithPassword] = useState(false)
  const [saved, setSaved] = useState<{ email: string; password: string | null } | null>(null)
  const save = useSaveAccount()

  const nextEmail = email.trim().toLowerCase()
  const emailChanged = nextEmail !== (student.email ?? '')
  const canSave = nextEmail !== '' && (emailChanged || withPassword) && !save.isPending

  // The password shows only once: Escape or a stray click must not lose it.
  const locked = save.isPending || (saved !== null && saved.password !== null)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!canSave) return
    const password = withPassword ? generatePassword() : null
    save.mutate(
      { studentId: student.id, email: emailChanged ? nextEmail : null, password },
      { onSuccess: () => setSaved({ email: nextEmail, password }) },
    )
  }

  return (
    <DialogFrame open onOpenChange={(open) => !open && !locked && onClose()} title={`Tài khoản: ${student.full_name}`}>
      {saved !== null ? (
        <div className="space-y-4 text-sm">
          <p>
            Đã lưu cho <strong>{student.full_name}</strong>: <strong>{saved.email}</strong>
          </p>
          {saved.password !== null && (
            <div className="space-y-2 rounded-lg bg-muted p-4">
              <p>Mật khẩu (chỉ hiện một lần, chép lại cho học viên):</p>
              <p className="font-mono text-lg select-all">{saved.password}</p>
            </div>
          )}
          <Button type="button" onClick={onClose}>
            Xong
          </Button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="student-account-email">Email đăng nhập</Label>
            <Input
              id="student-account-email"
              type="email"
              required
              autoComplete="off"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Phải đúng email Google của em <strong>{student.full_name}</strong>. Sai email là lịch sử làm bài vào tay
              người khác.
            </p>
          </div>

          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-1"
              checked={withPassword}
              onChange={(e) => setWithPassword(e.target.checked)}
            />
            {hasAccount ? 'Tạo mật khẩu mới (mật khẩu cũ hết dùng được)' : 'Tạo kèm mật khẩu, cho em không dùng Google'}
          </label>

          {save.isError && (
            <p role="alert" className="rounded-lg bg-destructive/10 p-4 text-sm text-destructive">
              {save.error instanceof Error ? save.error.message : 'Lưu thất bại.'}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Huỷ
            </Button>
            <Button type="submit" disabled={!canSave}>
              {save.isPending ? 'Đang lưu…' : hasAccount ? 'Lưu' : 'Cấp tài khoản'}
            </Button>
          </div>
        </form>
      )}
    </DialogFrame>
  )
}
