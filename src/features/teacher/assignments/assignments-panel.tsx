import { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { FilterChip } from '@/components/filter-chip'
import { NumericPagination } from '@/components/numeric-pagination'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { ErrorNote } from '../components/error-note'
import { ClassFilter } from '../stats/stats-filters'
import { useTableParams } from '../table/use-table-params'
import { AssignmentActionDialog, type AssignmentAction } from './assignment-actions'
import { AssignmentCard } from './assignment-card'
import { AssignmentFormDialog } from './assignment-form-dialog'
import { ASSIGNMENTS_SCHEMA, STATE_FILTERS, type AssignmentState } from './assignment-status'
import { ASSIGNMENT_PAGE_SIZE, useAssignments, type AssignmentRow } from './use-assignments'

// Without a classId this is the admin list of every class; a class page has its own button in the header.
export function AssignmentsPanel({ classId, ended = false }: { classId?: string; ended?: boolean }) {
  const { state, update } = useTableParams(ASSIGNMENTS_SCHEMA)
  const { filters, page } = state
  const [creating, setCreating] = useState(false)
  const [opened, setOpened] = useState<{ action: AssignmentAction; row: AssignmentRow } | null>(null)
  const list = useAssignments(classId ?? filters.class, filters.state as AssignmentState | null, page)

  // Deleting the last row of a page would leave an empty page with no pager to leave it.
  const strayPage = page > 1 && !list.isPlaceholderData && list.data?.rows.length === 0
  useEffect(() => {
    if (strayPage) update({ page: 1 }, { replace: true })
  }, [strayPage, update])

  const filtered = filters.state !== null || (classId === undefined && filters.class !== null)
  const rows = list.data?.rows

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div role="tablist" aria-label="Lọc theo hạn" className="flex flex-wrap gap-2">
          {STATE_FILTERS.map((f) => (
            <FilterChip key={f.label} active={filters.state === f.value} onClick={() => update({ filters: { state: f.value } })}>
              {f.label}
            </FilterChip>
          ))}
        </div>
        {classId === undefined && <ClassFilter value={filters.class} onChange={(id) => update({ filters: { class: id } })} />}
        {ended && (
          <p className="text-muted-foreground ml-auto text-sm">Lớp đã kết thúc, mở lại lớp mới giao thêm bài được.</p>
        )}
        {classId === undefined && (
          <Button className="ml-auto" onClick={() => setCreating(true)}>
            <Plus />
            Giao bài
          </Button>
        )}
      </div>
      <ErrorNote error={list.error} fallback="Không tải được danh sách bài giao." />
      {list.isPending && <p className="text-muted-foreground text-sm">Đang tải…</p>}
      {rows?.length === 0 && (
        <p className="text-muted-foreground py-6 text-center text-sm">
          {filtered ? 'Không có bài giao nào khớp bộ lọc.' : 'Chưa giao bài nào.'}
        </p>
      )}
      {rows && rows.length > 0 && (
        <ul
          aria-label="Danh sách bài giao"
          aria-busy={list.isPlaceholderData}
          className={cn(
            'grid gap-3 transition-opacity md:grid-cols-2 xl:grid-cols-3',
            list.isPlaceholderData && 'opacity-60',
          )}
        >
          {rows.map((row) => (
            <AssignmentCard
              key={row.id}
              row={row}
              showClass={classId === undefined}
              onAction={(action) => setOpened({ action, row })}
            />
          ))}
        </ul>
      )}
      <NumericPagination
        page={page}
        pageSize={ASSIGNMENT_PAGE_SIZE}
        total={list.data?.total ?? 0}
        onPageChange={(next) => update({ page: next })}
      />
      {creating && <AssignmentFormDialog classId={null} onClose={() => setCreating(false)} />}
      {opened && <AssignmentActionDialog {...opened} onClose={() => setOpened(null)} />}
    </div>
  )
}
