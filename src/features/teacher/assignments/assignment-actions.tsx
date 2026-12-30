import { CalendarClock, Copy, Ellipsis, Repeat, Trash2 } from 'lucide-react'
import { DialogFrame } from '@/components/dialog-frame'
import { buttonVariants } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ErrorNote } from '../components/error-note'
import { AssignmentFormDialog } from './assignment-form-dialog'
import { AssignmentDeleteDialog, AssignmentDueDialog, type AssignmentRef } from './assignment-row-dialogs'
import { useAssignmentDetail } from './use-assignments'

export type AssignmentAction = 'due' | 'again' | 'copy' | 'delete'

const ITEMS = [
  { action: 'due', label: 'Đổi hạn nộp', Icon: CalendarClock },
  { action: 'again', label: 'Giao lại cho lớp này', Icon: Repeat },
  { action: 'copy', label: 'Giao cho lớp khác', Icon: Copy },
] as const

type MenuProps = { name: string; onAction: (action: AssignmentAction) => void }

export function AssignmentMenu({ name, onAction }: MenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={buttonVariants({ variant: 'ghost', size: 'icon-sm' })}
        aria-label={`Thao tác với bài giao ${name}`}
      >
        <Ellipsis />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {ITEMS.map(({ action, label, Icon }) => (
          <DropdownMenuItem key={action} onSelect={() => onAction(action)}>
            <Icon />
            {label}
          </DropdownMenuItem>
        ))}
        <DropdownMenuItem variant="destructive" onSelect={() => onAction('delete')}>
          <Trash2 />
          Xoá bài giao
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

type DialogProps = { action: AssignmentAction; row: AssignmentRef; onClose: () => void; onDeleted?: () => void }

export function AssignmentActionDialog({ action, row, onClose, onDeleted }: DialogProps) {
  if (action === 'due') return <AssignmentDueDialog row={row} onClose={onClose} />
  if (action === 'delete') return <AssignmentDeleteDialog row={row} onClose={onClose} onDeleted={onDeleted} />
  return <CopyDialog id={row.id} toSameClass={action === 'again'} onClose={onClose} />
}

function CopyDialog({ id, toSameClass, onClose }: { id: string; toSameClass: boolean; onClose: () => void }) {
  const { data, error } = useAssignmentDetail(id)
  if (data) return <AssignmentFormDialog classId={null} copy={{ from: data, toSameClass }} onClose={onClose} />
  return (
    <DialogFrame open onOpenChange={(open) => !open && onClose()} title="Giao lại bài">
      {error ? (
        <ErrorNote error={error} fallback="Không tải được bài giao." />
      ) : (
        <p className="text-muted-foreground text-sm">Đang tải…</p>
      )}
    </DialogFrame>
  )
}
