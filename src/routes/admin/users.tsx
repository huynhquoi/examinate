import { useEffect, useState } from 'react'
import { Plus, School } from 'lucide-react'
import { DialogFrame } from '@/components/dialog-frame'
import { NumericPagination } from '@/components/numeric-pagination'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { PasswordOnce } from '@/features/teacher/components/password-once'
import { StudentAccountDialog } from '@/features/teacher/components/student-account-dialog'
import { StudentEditDialog } from '@/features/teacher/components/student-edit-dialog'
import { TeacherCreateDialog } from '@/features/teacher/components/teacher-create-dialog'
import { BulkClassDialog } from '@/features/teacher/people/bulk-class-dialog'
import { ClassFilter, RoleFilter } from '@/features/teacher/people/people-filters'
import { PEOPLE_SCHEMA } from '@/features/teacher/people/people-schema'
import { PeopleTable } from '@/features/teacher/people/people-table'
import type { StudentDialog } from '@/features/teacher/people/person-actions'
import { PEOPLE_PAGE_SIZE, selectableId, usePeople, type IssuedPassword } from '@/features/teacher/people/use-people'
import { BulkActionBar } from '@/features/teacher/table/bulk-action-bar'
import { TableToolbar } from '@/features/teacher/table/table-toolbar'
import { useRowSelection } from '@/features/teacher/table/use-row-selection'
import { useTableParams } from '@/features/teacher/table/use-table-params'

type PageDialog = StudentDialog | { kind: 'create' } | { kind: 'bulk' }

export function AdminUsers() {
  const { state, update, search } = useTableParams(PEOPLE_SCHEMA)
  const [dialog, setDialog] = useState<PageDialog | null>(null)
  const [issued, setIssued] = useState<IssuedPassword | null>(null)
  const list = usePeople(state)
  const people = list.data?.people ?? []
  const selection = useRowSelection(people.map(selectableId).filter((id) => id !== null), JSON.stringify(state))
  const close = () => setDialog(null)

  // The last row of this page is gone, and an empty page carries no total to paginate back with.
  const pastEnd = state.page > 1 && !list.isPlaceholderData && list.data?.people.length === 0
  useEffect(() => {
    if (pastEnd) update({ page: 1 }, { replace: true })
  }, [pastEnd, update])

  const onMoved = () => {
    selection.clear()
    close()
  }

  return (
    <div className="w-full space-y-4">
      <PageHeader
        title="Người dùng"
        meta="Tài khoản học viên tạo ở trang của từng lớp."
        actions={
          <Button type="button" onClick={() => setDialog({ kind: 'create' })}>
            <Plus />
            Tạo giáo viên
          </Button>
        }
      />

      <RoleFilter filters={state.filters} onChange={update} />
      <TableToolbar searchLabel="Tìm theo tên, email hoặc mã HV" query={state.q} onSearch={search}>
        <ClassFilter filters={state.filters} onChange={update} />
      </TableToolbar>
      <BulkActionBar count={selection.selected.size} noun="học viên" onClear={selection.clear}>
        <Button type="button" size="sm" onClick={() => setDialog({ kind: 'bulk' })}>
          <School />
          Xếp lớp
        </Button>
      </BulkActionBar>

      <PeopleTable
        people={list.data?.people}
        loading={list.isPending}
        stale={list.isPlaceholderData}
        error={list.error}
        sort={{ value: state.sort, onChange: (sort) => update({ sort }) }}
        selection={selection}
        onPassword={setIssued}
        onDialog={setDialog}
      />
      {list.data && (
        <NumericPagination
          page={state.page}
          pageSize={PEOPLE_PAGE_SIZE}
          total={list.data.total}
          onPageChange={(page) => update({ page })}
        />
      )}

      {issued !== null && (
        <DialogFrame open onOpenChange={() => {}} title="Mật khẩu mới">
          <PasswordOnce {...issued} onDone={() => setIssued(null)} />
        </DialogFrame>
      )}
      {dialog?.kind === 'create' && <TeacherCreateDialog onClose={close} />}
      {dialog?.kind === 'account' && <StudentAccountDialog student={dialog.student} onClose={close} />}
      {dialog?.kind === 'edit' && <StudentEditDialog student={dialog.student} onClose={close} />}
      {dialog?.kind === 'bulk' && (
        <BulkClassDialog
          students={people.filter((p) => p.student_id !== null && selection.selected.has(p.student_id))}
          onMoved={onMoved}
          onClose={close}
        />
      )}
    </div>
  )
}
