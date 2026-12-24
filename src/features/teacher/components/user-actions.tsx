import { useState } from 'react'
import { Ban, Ellipsis, KeyRound, Trash2, UserCheck, UserCog } from 'lucide-react'
import { DialogFrame } from '@/components/dialog-frame'
import { buttonVariants } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { generatePassword } from '../generate-password'
import type { UserChange } from '../manage-users-api'
import { staffName, useUpdateUser, type UserRow } from '../use-users'
import { PasswordOnce } from './password-once'

export function UserActions({ user }: { user: UserRow }) {
  const update = useUpdateUser()
  const [password, setPassword] = useState<string | null>(null)
  const name = staffName(user)

  if (user.role === 'admin') return null

  const run = (question: string, change: UserChange, onSuccess?: () => void) => {
    if (!window.confirm(question)) return
    update.mutate(
      { userId: user.user_id, change },
      { onSuccess, onError: (err) => window.alert(err instanceof Error ? err.message : 'Lưu thất bại.') },
    )
  }

  const newPassword = () => {
    const next = generatePassword()
    run(`Tạo mật khẩu mới cho ${name}? Mật khẩu cũ hết dùng được.`, { action: 'set-user-password', password: next }, () =>
      setPassword(next),
    )
  }

  const toggleRole = () =>
    user.role === 'teacher'
      ? run(`Chuyển ${name} thành học viên? Người này sẽ không vào được khu quản lý.`, { action: 'set-role', role: 'student' })
      : run(
          `Chuyển ${name} thành giáo viên? Người này rời lớp đang học và được tự tạo lớp, cấp tài khoản học viên.`,
          { action: 'set-role', role: 'teacher' },
        )

  const toggleDisabled = () =>
    user.is_disabled
      ? run(`Bật lại tài khoản ${name}?`, { action: 'set-disabled', disabled: false })
      : run(`Vô hiệu hoá ${name}? Người này mất quyền truy cập ngay, dữ liệu vẫn giữ.`, {
          action: 'set-disabled',
          disabled: true,
        })

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          className={buttonVariants({ variant: 'ghost', size: 'icon-sm' })}
          aria-label={`Thao tác với ${name}`}
          disabled={update.isPending}
        >
          <Ellipsis />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          {user.is_orphan ? (
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => run(`Xoá tài khoản ${user.email}?`, { action: 'delete-orphan' })}
            >
              <Trash2 />
              Xoá tài khoản
            </DropdownMenuItem>
          ) : (
            <>
              <DropdownMenuItem onSelect={toggleRole}>
                <UserCog />
                {user.role === 'teacher' ? 'Chuyển thành học viên' : 'Chuyển thành giáo viên'}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={newPassword}>
                <KeyRound />
                Tạo mật khẩu mới
              </DropdownMenuItem>
              <DropdownMenuItem variant={user.is_disabled ? 'default' : 'destructive'} onSelect={toggleDisabled}>
                {user.is_disabled ? <UserCheck /> : <Ban />}
                {user.is_disabled ? 'Bật lại' : 'Vô hiệu hoá'}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {password !== null && (
        <DialogFrame open onOpenChange={() => {}} title="Mật khẩu mới">
          <PasswordOnce name={name} email={user.email} password={password} onDone={() => setPassword(null)} />
        </DialogFrame>
      )}
    </>
  )
}
