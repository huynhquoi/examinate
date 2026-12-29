import { Ellipsis, Pencil, Trash2, UserCog } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { ClassRow } from '../use-classes'

type Props = {
  row: ClassRow
  disabled: boolean
  onRename: () => void
  // Absent for a teacher, who cannot hand a class over.
  onReassign?: () => void
  onDelete: () => void
}

export function ClassActionsMenu({ row, disabled, onRename, onReassign, onDelete }: Props) {
  const locked = row.studentCount > 0
  // Not `disabled`: Radix skips disabled items on the keyboard, which would hide the reason.
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={buttonVariants({ variant: 'ghost', size: 'icon-sm' })}
        aria-label={`Thao tác với lớp ${row.name}`}
        disabled={disabled}
      >
        <Ellipsis />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuItem onSelect={onRename}>
          <Pencil />
          Đổi tên
        </DropdownMenuItem>
        {onReassign && (
          <DropdownMenuItem onSelect={onReassign}>
            <UserCog />
            Chuyển giáo viên
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          variant="destructive"
          aria-disabled={locked}
          className={locked ? 'opacity-50' : undefined}
          onSelect={(event) => (locked ? event.preventDefault() : onDelete())}
        >
          <Trash2 />
          <span>
            Xoá lớp
            {locked && <span className="block text-xs">Còn {row.studentCount} học viên, chuyển hoặc xoá các em trước</span>}
          </span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
