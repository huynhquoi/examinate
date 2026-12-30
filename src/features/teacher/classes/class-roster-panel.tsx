import { useState } from 'react'
import { Download, Loader2, UserPlus } from 'lucide-react'
import { FilterChip } from '@/components/filter-chip'
import { Button } from '@/components/ui/button'
import { ErrorNote } from '../components/error-note'
import type { StudentDialogKind } from '../components/student-actions'
import { StudentAccountDialog } from '../components/student-account-dialog'
import { StudentBulkImport } from '../components/student-bulk-import'
import { StudentEditDialog } from '../components/student-edit-dialog'
import { BulkClassDialog } from '../people/bulk-class-dialog'
import { BulkActionBar } from '../table/bulk-action-bar'
import { foldText } from '../table/fold-text'
import type { TableSchema } from '../table/table-params'
import { TableToolbar } from '../table/table-toolbar'
import { useRowSelection } from '../table/use-row-selection'
import { useTableParams } from '../table/use-table-params'
import type { ClassProgressRow } from '../use-classes'
import type { StudentSummary } from '../use-students'
import { ClassRosterTable } from './class-roster-table'
import { exportStudents } from './export-students'
import { RemoveFromClassDialog } from './remove-from-class-dialog'

const MAX_PER_CALL = 50

const ROSTER_SCHEMA: TableSchema<'account'> = {
  filters: { account: (v) => v === 'none' },
  sorts: [],
  defaultSort: '',
}

type Props = { classId: string; className: string; rows: ClassProgressRow[]; active: boolean }

// `active` is false while another tab is open: the panel stays mounted but the URL filters are not its own then.
export function ClassRosterPanel({ classId, className, rows, active }: Props) {
  const { state, update, search } = useTableParams(ROSTER_SCHEMA)
  const query = active ? state.q : ''
  const account = active ? state.filters.account : null
  const [adding, setAdding] = useState(false)
  const [bulk, setBulk] = useState<'move' | 'remove' | null>(null)
  // Held here, not in the row: issuing an account drops the row from the "no account" filter with its password unread.
  const [dialog, setDialog] = useState<{ kind: StudentDialogKind; student: StudentSummary } | null>(null)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<unknown>(null)

  const words = foldText(query).split(/\s+/).filter(Boolean)
  const shown = rows.filter((r) => {
    if (account !== null && r.email !== null) return false
    const text = foldText(`${r.full_name} ${r.student_code ?? ''} ${r.email ?? ''}`)
    return words.every((w) => text.includes(w))
  })
  const selection = useRowSelection(
    shown.map((r) => r.student_id),
    `${classId}|${query}|${account}`,
  )
  const picked = shown.filter((r) => selection.selected.has(r.student_id))
  const tooMany = picked.length > MAX_PER_CALL
  const finish = () => {
    setBulk(null)
    selection.clear()
  }

  const runExport = async (students: ClassProgressRow[]) => {
    setExporting(true)
    setExportError(null)
    try {
      await exportStudents(className, students)
    } catch {
      setExportError(new Error('Không xuất được file. Kiểm tra mạng rồi thử lại.'))
    } finally {
      setExporting(false)
    }
  }

  const exportIcon = exporting ? <Loader2 className="animate-spin" /> : <Download />
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" disabled={exporting || shown.length === 0} onClick={() => void runExport(shown)}>
          {exportIcon}
          Xuất Excel
        </Button>
        <Button aria-expanded={adding} onClick={() => setAdding((open) => !open)}>
          <UserPlus />
          {adding ? 'Ẩn phần thêm' : 'Thêm học viên'}
        </Button>
      </div>
      <div hidden={!adding}>
        <StudentBulkImport classId={classId} />
      </div>
      <TableToolbar searchLabel="Tìm theo tên, mã, email" query={query} onSearch={search}>
        <div role="tablist" aria-label="Lọc theo tài khoản" className="flex flex-wrap gap-2">
          <FilterChip active={account === null} onClick={() => update({ filters: { account: null } })}>
            Tất cả
          </FilterChip>
          <FilterChip active={account !== null} onClick={() => update({ filters: { account: 'none' } })}>
            Chưa có tài khoản
          </FilterChip>
        </div>
      </TableToolbar>
      <ErrorNote error={exportError} fallback="Không xuất được file." />
      <ClassRosterTable
        classId={classId}
        rows={shown}
        emptyText={rows.length === 0 ? 'Lớp chưa có học viên. Bấm "Thêm học viên" ở trên.' : 'Không có học viên nào khớp.'}
        selection={selection}
        onDialog={(kind, student) => setDialog({ kind, student })}
      />
      <BulkActionBar count={picked.length} noun="học viên" onClear={selection.clear}>
        <Button size="sm" variant="outline" disabled={exporting} onClick={() => void runExport(picked)}>
          {exportIcon}
          Xuất Excel
        </Button>
        <Button size="sm" variant="outline" disabled={tooMany} onClick={() => setBulk('move')}>
          Chuyển lớp
        </Button>
        <Button size="sm" variant="destructive" disabled={tooMany} onClick={() => setBulk('remove')}>
          Đưa ra khỏi lớp
        </Button>
        {tooMany && <p className="w-full text-xs">Chuyển lớp và đưa ra khỏi lớp tối đa {MAX_PER_CALL} em mỗi lần.</p>}
      </BulkActionBar>
      {bulk === 'move' && (
        <BulkClassDialog
          students={picked.map((r) => ({ student_id: r.student_id, class_id: classId }))}
          onMoved={finish}
          onClose={() => setBulk(null)}
        />
      )}
      {bulk === 'remove' && (
        <RemoveFromClassDialog classId={classId} students={picked} onRemoved={finish} onClose={() => setBulk(null)} />
      )}
      {dialog?.kind === 'account' && <StudentAccountDialog student={dialog.student} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'edit' && <StudentEditDialog student={dialog.student} onClose={() => setDialog(null)} />}
    </div>
  )
}
