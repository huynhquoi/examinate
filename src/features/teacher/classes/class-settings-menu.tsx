import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Archive, ArchiveRestore, CalendarDays, Ellipsis, Pencil, Settings, Trash2, UserCog } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ClassNameDialog } from '../components/class-name-dialog'
import { ClassReassignDialog } from '../components/class-reassign-dialog'
import { useIsAdmin, useManageBase } from '../staff-role'
import type { ClassRow } from '../use-classes'
import { ClassConfirmDialog, type ClassConfirmAction } from './class-confirm-dialog'
import { ClassDatesDialog } from './class-dates-dialog'

type Props = { row: ClassRow; gear?: boolean; onDeleted?: () => void }

export function ClassSettingsMenu({ row, gear = false, onDeleted }: Props) {
  const isAdmin = useIsAdmin()
  const base = useManageBase()
  const navigate = useNavigate()
  const [opened, setOpened] = useState<'rename' | 'dates' | 'reassign' | ClassConfirmAction | null>(null)
  const close = () => setOpened(null)
  const locked = row.studentCount > 0
  // A class with a schedule gets its dates from there, so the plain date form would be refused.
  const openDates = () =>
    row.plannedSessions === null ? setOpened('dates') : navigate(`${base}/classes/${row.id}?tab=schedule`)

  // Not `disabled`: Radix skips disabled items on the keyboard, which would hide the reason.
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          className={buttonVariants({ variant: gear ? 'outline' : 'ghost', size: gear ? 'icon' : 'icon-sm' })}
          aria-label={`Thao tác với lớp ${row.name}`}
        >
          {gear ? <Settings /> : <Ellipsis />}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuItem onSelect={() => setOpened('rename')}>
            <Pencil />
            Đổi tên
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={openDates}>
            <CalendarDays />
            Ngày học
          </DropdownMenuItem>
          {isAdmin && (
            <DropdownMenuItem onSelect={() => setOpened('reassign')}>
              <UserCog />
              Chuyển giáo viên
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={() => setOpened(row.endedAt === null ? 'end' : 'reopen')}>
            {row.endedAt === null ? <Archive /> : <ArchiveRestore />}
            {row.endedAt === null ? 'Kết thúc lớp' : 'Mở lại lớp'}
          </DropdownMenuItem>
          <DropdownMenuItem
            variant="destructive"
            aria-disabled={locked}
            className={locked ? 'opacity-50' : undefined}
            onSelect={(event) => (locked ? event.preventDefault() : setOpened('delete'))}
          >
            <Trash2 />
            <span>
              Xoá lớp
              {locked && (
                <span className="block text-xs">Còn {row.studentCount} học viên, chuyển hoặc đưa các em ra khỏi lớp trước</span>
              )}
            </span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {opened === 'rename' && <ClassNameDialog target={row} onClose={close} />}
      {opened === 'dates' && <ClassDatesDialog target={row} onClose={close} />}
      {opened === 'reassign' && <ClassReassignDialog target={row} onClose={close} />}
      {(opened === 'end' || opened === 'reopen' || opened === 'delete') && (
        <ClassConfirmDialog row={row} action={opened} onDeleted={onDeleted} onClose={close} />
      )}
    </>
  )
}
