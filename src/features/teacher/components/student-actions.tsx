import { useState } from 'react'
import { Ellipsis, KeyRound, Pencil, Trash2 } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useDeleteStudent, type StudentSummary } from '../use-students'
import { StudentAccountDialog } from './student-account-dialog'
import { StudentEditDialog } from './student-edit-dialog'

export function StudentActions({ student }: { student: StudentSummary }) {
  const [dialog, setDialog] = useState<'account' | 'edit' | null>(null)
  const remove = useDeleteStudent()
  const close = () => setDialog(null)

  const confirmDelete = () => {
    if (!window.confirm(`Xoá ${student.full_name} sẽ xoá tài khoản và toàn bộ lịch sử luyện tập của em này. Xoá?`)) return
    remove.mutate(student.id, {
      onError: (err) => window.alert(err instanceof Error ? err.message : 'Xoá thất bại.'),
    })
  }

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
          <DropdownMenuItem onSelect={() => setDialog('account')}>
            <KeyRound />
            {student.email === null ? 'Cấp tài khoản' : 'Tài khoản'}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setDialog('edit')}>
            <Pencil />
            Sửa, chuyển lớp
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onSelect={confirmDelete}>
            <Trash2 />
            Xoá
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {dialog === 'account' && <StudentAccountDialog student={student} onClose={close} />}
      {dialog === 'edit' && <StudentEditDialog student={student} onClose={close} />}
    </>
  )
}
