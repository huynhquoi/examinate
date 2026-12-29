import { Ban, Ellipsis, KeyRound, Trash2, UserCheck, UserCog } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { StudentMenuItems } from '../components/student-actions'
import type { UserChange } from '../manage-users-api'
import { useDeleteStudent, type StudentSummary } from '../use-students'
import { personName, studentOf, useUpdateUser, type IssuedPassword, type Person } from './use-people'

export type StudentDialog = { kind: 'account' | 'edit'; student: StudentSummary }

type Props = {
  person: Person
  onPassword: (issued: IssuedPassword) => void
  // Opened by the page: this row can leave the list on the next refetch, taking a one-time password with it.
  onDialog: (dialog: StudentDialog) => void
}

export function PersonActions({ person, onPassword, onDialog }: Props) {
  const update = useUpdateUser()
  const remove = useDeleteStudent()
  const student = studentOf(person)
  const name = personName(person)
  const { user_id: userId, email } = person

  if (person.role === 'admin') return null

  const run = (question: string, change: UserChange) => {
    if (userId === null || !window.confirm(question)) return
    // mutate() callbacks are dropped when this row unmounts, and the new password would be lost with them.
    update.mutateAsync({ userId, change }).then(
      ({ password }) => password && onPassword({ name, email: email ?? '', password }),
      (err) => window.alert(err instanceof Error ? err.message : 'Lưu thất bại.'),
    )
  }

  const toggleRole = () =>
    person.role === 'teacher'
      ? run(`Chuyển ${name} thành học viên? Người này sẽ không vào được khu quản lý.`, { action: 'set-role', role: 'student' })
      : run(
          `Chuyển ${name} thành giáo viên? Người này rời lớp đang học, được tự tạo lớp và cấp tài khoản học viên. Mật khẩu cũ hết dùng được, mật khẩu mới sẽ hiện một lần.`,
          { action: 'set-role', role: 'teacher' },
        )

  const toggleDisabled = () =>
    person.is_disabled
      ? run(`Bật lại tài khoản ${name}?`, { action: 'set-disabled', disabled: false })
      : run(`Vô hiệu hoá ${name}? Người này mất quyền truy cập ngay, dữ liệu vẫn giữ.`, {
          action: 'set-disabled',
          disabled: true,
        })

  const hasUserItems = person.has_account && !person.is_orphan

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={buttonVariants({ variant: 'ghost', size: 'icon-sm' })}
        aria-label={`Thao tác với ${name}`}
        disabled={update.isPending || remove.isPending}
      >
        <Ellipsis />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        {hasUserItems && (
          <>
            <DropdownMenuItem onSelect={toggleRole}>
              <UserCog />
              {person.role === 'teacher' ? 'Chuyển thành học viên' : 'Chuyển thành giáo viên'}
            </DropdownMenuItem>
            {student === null && (
              <DropdownMenuItem
                onSelect={() =>
                  run(`Tạo mật khẩu mới cho ${name}? Mật khẩu cũ hết dùng được.`, { action: 'set-user-password' })
                }
              >
                <KeyRound />
                Tạo mật khẩu mới
              </DropdownMenuItem>
            )}
            <DropdownMenuItem variant={person.is_disabled ? 'default' : 'destructive'} onSelect={toggleDisabled}>
              {person.is_disabled ? <UserCheck /> : <Ban />}
              {person.is_disabled ? 'Bật lại' : 'Vô hiệu hoá'}
            </DropdownMenuItem>
          </>
        )}
        {hasUserItems && student !== null && <DropdownMenuSeparator />}
        {student !== null && (
          <StudentMenuItems student={student} remove={remove} onOpen={(kind) => onDialog({ kind, student })} />
        )}
        {person.is_orphan && person.student_id === null && (
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => run(`Xoá tài khoản ${email}?`, { action: 'delete-orphan' })}
          >
            <Trash2 />
            Xoá tài khoản
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
