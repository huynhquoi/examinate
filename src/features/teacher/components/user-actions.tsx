import { Ban, Ellipsis, KeyRound, Trash2, UserCheck, UserCog } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { generatePassword } from '../generate-password'
import type { UserChange } from '../manage-users-api'
import { staffName, useUpdateUser, type UserRow } from '../use-users'

export type IssuedPassword = { name: string; email: string; password: string }

type Props = { user: UserRow; onPassword: (issued: IssuedPassword) => void }

export function UserActions({ user, onPassword }: Props) {
  const update = useUpdateUser()
  const name = staffName(user)

  if (user.role === 'admin') return null

  const run = (question: string, change: UserChange, onSuccess?: () => void) => {
    if (!window.confirm(question)) return
    // mutate() callbacks are dropped when this row unmounts, and the new password would be lost with them.
    update
      .mutateAsync({ userId: user.user_id, change })
      .then(onSuccess, (err) => window.alert(err instanceof Error ? err.message : 'Lưu thất bại.'))
  }

  const newPassword = () => {
    const next = generatePassword()
    run(`Tạo mật khẩu mới cho ${name}? Mật khẩu cũ hết dùng được.`, { action: 'set-user-password', password: next }, () =>
      onPassword({ name, email: user.email, password: next }),
    )
  }

  const promote = () => {
    const next = generatePassword()
    run(
      `Chuyển ${name} thành giáo viên? Người này rời lớp đang học, được tự tạo lớp và cấp tài khoản học viên. Mật khẩu cũ hết dùng được, mật khẩu mới sẽ hiện một lần.`,
      { action: 'set-role', role: 'teacher', password: next },
      () => onPassword({ name, email: user.email, password: next }),
    )
  }

  const toggleRole = () =>
    user.role === 'teacher'
      ? run(`Chuyển ${name} thành học viên? Người này sẽ không vào được khu quản lý.`, { action: 'set-role', role: 'student' })
      : promote()

  const toggleDisabled = () =>
    user.is_disabled
      ? run(`Bật lại tài khoản ${name}?`, { action: 'set-disabled', disabled: false })
      : run(`Vô hiệu hoá ${name}? Người này mất quyền truy cập ngay, dữ liệu vẫn giữ.`, {
          action: 'set-disabled',
          disabled: true,
        })

  return (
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
  )
}
