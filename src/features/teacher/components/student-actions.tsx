import { useState } from 'react'
import { Ellipsis, KeyRound, Pencil, Trash2 } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useDeleteStudent, type StudentSummary } from '../use-students'
import { StudentAccountDialog } from './student-account-dialog'
import { StudentEditDialog } from './student-edit-dialog'

type MenuItemsProps = {
  student: StudentSummary
  // Owned by the menu trigger, which stays mounted and disabled while the delete runs.
  remove: ReturnType<typeof useDeleteStudent>
  onOpen: (dialog: 'account' | 'edit') => void
}

export function StudentMenuItems({ student, remove, onOpen }: MenuItemsProps) {
  const confirmDelete = () => {
    if (!window.confirm(`Xoá ${student.full_name} sẽ xoá tài khoản và toàn bộ lịch sử luyện tập của em này. Xoá?`)) return
    // mutate() callbacks are dropped when this row unmounts.
    remove
      .mutateAsync(student.id)
      .catch((err) => window.alert(err instanceof Error ? err.message : 'Xoá thất bại.'))
  }

  return (
    <>
      <DropdownMenuItem onSelect={() => onOpen('account')}>
        <KeyRound />
        {student.email === null ? 'Cấp tài khoản' : 'Tài khoản'}
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={() => onOpen('edit')}>
        <Pencil />
        Sửa, chuyển lớp
      </DropdownMenuItem>
      <DropdownMenuItem variant="destructive" onSelect={confirmDelete}>
        <Trash2 />
        Xoá
      </DropdownMenuItem>
    </>
  )
}

export function StudentActions({ student }: { student: StudentSummary }) {
  const [dialog, setDialog] = useState<'account' | 'edit' | null>(null)
  const remove = useDeleteStudent()
  const close = () => setDialog(null)

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          className={buttonVariants({ variant: 'ghost', size: 'icon-sm' })}
          aria-label={`Thao tác với ${student.full_name}`}
          disabled={remove.isPending}
        >
          <Ellipsis />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-56">
          <StudentMenuItems student={student} remove={remove} onOpen={setDialog} />
        </DropdownMenuContent>
      </DropdownMenu>
      {dialog === 'account' && <StudentAccountDialog student={student} onClose={close} />}
      {dialog === 'edit' && <StudentEditDialog student={student} onClose={close} />}
    </>
  )
}
