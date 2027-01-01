import { useState } from 'react'
import { Plus, Wallet } from 'lucide-react'
import { Link } from 'react-router-dom'
import { FilterChip } from '@/components/filter-chip'
import { PageHeader } from '@/components/page-header'
import { Button, buttonVariants } from '@/components/ui/button'
import { ClassCard } from '@/features/teacher/classes/class-card'
import { ClassListTiles } from '@/features/teacher/classes/class-list-tiles'
import { ClassesTable } from '@/features/teacher/classes/classes-table'
import { useTeacherName } from '@/features/teacher/classes/use-teacher-name'
import { ClassNameDialog } from '@/features/teacher/components/class-name-dialog'
import { ErrorNote } from '@/features/teacher/components/error-note'
import { foldText } from '@/features/teacher/table/fold-text'
import type { TableSchema } from '@/features/teacher/table/table-params'
import { TableToolbar } from '@/features/teacher/table/table-toolbar'
import { useTableParams } from '@/features/teacher/table/use-table-params'
import { SharedCalendar } from '@/features/teacher/schedule/shared-calendar'
import { TodaySessionsCard } from '@/features/teacher/schedule/today-sessions-card'
import { useClasses, useClassListStats } from '@/features/teacher/use-classes'

const SCHEMA: TableSchema<'state' | 'view'> = {
  filters: { state: (value) => value === 'ended', view: (value) => value === 'table' || value === 'calendar' },
  sorts: [],
  defaultSort: '',
}
const STATES = [
  { value: null, label: 'Đang dạy' },
  { value: 'ended', label: 'Đã kết thúc' },
]
const VIEWS = [
  { value: null, label: 'Thẻ' },
  { value: 'table', label: 'Bảng' },
  { value: 'calendar', label: 'Lịch' },
]

export function TeacherClasses() {
  const [creating, setCreating] = useState(false)
  const { state, update, search } = useTableParams(SCHEMA)
  const { q, filters } = state
  const classes = useClasses()
  const stats = useClassListStats()
  const teacherName = useTeacherName()

  const inState = classes.data?.filter((c) => (c.endedAt !== null) === (filters.state === 'ended'))
  const needle = foldText(q)
  const rows = inState?.filter((c) => foldText(`${c.name} ${teacherName?.(c.teacherId) ?? ''}`).includes(needle))
  const emptyText =
    q !== ''
      ? 'Không có lớp nào khớp tìm kiếm.'
      : filters.state === 'ended'
        ? 'Chưa có lớp nào kết thúc.'
        : 'Chưa có lớp nào đang dạy. Tạo lớp rồi thêm học viên vào.'

  return (
    <div className="w-full space-y-4">
      <PageHeader
        title="Lớp học"
        actions={
          <div className="flex flex-wrap gap-2">
            {teacherName === null && (
              <Link to="/classes/tuition" className={buttonVariants({ variant: 'outline' })}>
                <Wallet />
                Học phí
              </Link>
            )}
            <Button type="button" onClick={() => setCreating(true)}>
              <Plus />
              Tạo lớp
            </Button>
          </div>
        }
      />
      <ErrorNote error={classes.error} fallback="Không tải được danh sách lớp." />
      <ErrorNote error={stats.error} fallback="Không tải được hoạt động 7 ngày của các lớp." />
      {classes.isPending && <p className="text-muted-foreground text-sm">Đang tải…</p>}
      {classes.data && rows && (
        <>
          <ClassListTiles classes={classes.data} stats={stats.data} statsLoading={stats.isPending} />
          <TodaySessionsCard classes={classes.data} teacherName={teacherName} />
          <TableToolbar searchLabel={teacherName ? 'Tìm tên lớp, giáo viên' : 'Tìm tên lớp'} query={q} onSearch={search}>
            <div role="tablist" aria-label="Lọc theo tình trạng lớp" className="flex flex-wrap gap-2">
              {STATES.map((f) => (
                <FilterChip key={f.label} active={filters.state === f.value} onClick={() => update({ filters: { state: f.value } })}>
                  {f.label}
                </FilterChip>
              ))}
            </div>
            <div role="tablist" aria-label="Kiểu hiển thị" className="flex flex-wrap gap-2 sm:ml-auto">
              {VIEWS.map((v) => (
                <FilterChip key={v.label} active={filters.view === v.value} onClick={() => update({ filters: { view: v.value } })}>
                  {v.label}
                </FilterChip>
              ))}
            </div>
          </TableToolbar>
          {rows.length === 0 && <p className="text-muted-foreground py-6 text-center text-sm">{emptyText}</p>}
          {rows.length > 0 && filters.view === 'table' && (
            <ClassesTable rows={rows} stats={stats.data} statsLoading={stats.isPending} teacherName={teacherName} />
          )}
          {rows.length > 0 && filters.view === 'calendar' && <SharedCalendar classes={rows} teacherName={teacherName} />}
          {rows.length > 0 && filters.view === null && (
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {rows.map((c) => (
                <ClassCard key={c.id} row={c} stats={stats.data?.get(c.id)} teacher={teacherName?.(c.teacherId) ?? null} />
              ))}
            </ul>
          )}
        </>
      )}
      {creating && <ClassNameDialog target={null} onClose={() => setCreating(false)} />}
    </div>
  )
}
