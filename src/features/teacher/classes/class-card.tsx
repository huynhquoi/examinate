import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { useManageBase } from '../staff-role'
import type { ClassRow, ClassStats } from '../use-classes'
import { ClassSettingsMenu } from './class-settings-menu'

type Props = { row: ClassRow; stats: ClassStats | undefined; teacher: string | null }

export function ClassCard({ row, stats, teacher }: Props) {
  const base = useManageBase()
  return (
    <li className="border-border bg-card relative flex min-w-0 flex-col gap-3 rounded-xl border-[1.5px] p-4 sm:p-5">
      <div className="flex items-start gap-2">
        <div className="min-w-0 grow">
          <Link
            to={`${base}/classes/${row.id}`}
            className="focus-visible:after:ring-ring/50 font-semibold break-words outline-none after:absolute after:inset-0 after:rounded-xl hover:underline focus-visible:after:ring-2"
          >
            {row.name}
          </Link>
          {teacher !== null && <p className="text-muted-foreground text-sm">Giáo viên {teacher}</p>}
        </div>
        <div className="relative z-10 -mt-1 -mr-1">
          <ClassSettingsMenu row={row} />
        </div>
      </div>
      <p className="text-sm">
        <strong className="tabular-nums">{stats?.student_count ?? row.studentCount}</strong> học viên
        {stats && (
          <span className="text-muted-foreground">
            {' '}
            · {stats.active_students} em học, {stats.submissions} bài nộp trong 7 ngày
          </span>
        )}
      </p>
      <div className="mt-auto flex flex-wrap gap-2 empty:hidden">
        {row.endedAt !== null && <Badge variant="muted">Đã kết thúc</Badge>}
        {stats !== undefined && stats.inactive_students > 0 && (
          <Badge variant="muted">{stats.inactive_students} em 7 ngày chưa học</Badge>
        )}
        {stats !== undefined && stats.overdue_students > 0 && (
          <Badge variant="destructive">{stats.overdue_students} em có bài quá hạn</Badge>
        )}
        {stats !== undefined && stats.due_soon > 0 && (
          <Badge variant="reading">{stats.due_soon} bài đến hạn trong 3 ngày</Badge>
        )}
      </div>
    </li>
  )
}
