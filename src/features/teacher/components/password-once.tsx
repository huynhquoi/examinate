import { Button } from '@/components/ui/button'

type Props = { name: string; email: string; password: string | null; onDone: () => void }

export function PasswordOnce({ name, email, password, onDone }: Props) {
  return (
    <div className="space-y-4 text-sm">
      <p>
        Đã lưu cho <strong>{name}</strong>: <strong>{email}</strong>
      </p>
      {password !== null && (
        <div className="space-y-2 rounded-lg bg-muted p-4">
          <p>Mật khẩu (chỉ hiện một lần, chép lại để đưa cho người dùng):</p>
          <p className="font-mono text-lg select-all">{password}</p>
        </div>
      )}
      <Button type="button" onClick={onDone}>
        Xong
      </Button>
    </div>
  )
}
