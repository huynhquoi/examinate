import { useState } from 'react'
import { Download, Loader2 } from 'lucide-react'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { useTeacherName } from '@/features/teacher/classes/use-teacher-name'
import { ErrorNote } from '@/features/teacher/components/error-note'
import { UUID_PATTERN } from '@/features/teacher/people/people-schema'
import { staffName, useStaffUsers } from '@/features/teacher/people/use-people'
import { useIsAdmin } from '@/features/teacher/staff-role'
import { FilterSelect } from '@/features/teacher/stats/stats-filters'
import type { TableSchema } from '@/features/teacher/table/table-params'
import { useTableParams } from '@/features/teacher/table/use-table-params'
import { exportTuitionClasses, exportTuitionDebtors } from '@/features/teacher/tuition/export-tuition'
import { TuitionClassTable } from '@/features/teacher/tuition/tuition-class-table'
import { TuitionDebtorTable } from '@/features/teacher/tuition/tuition-debtor-table'
import { TuitionMonthlyChart } from '@/features/teacher/tuition/tuition-monthly-chart'
import { TuitionTotalsTiles } from '@/features/teacher/tuition/tuition-totals-tiles'
import { useTuitionMonthly, useTuitionOverview } from '@/features/teacher/tuition/use-tuition-overview'

const SCHEMA: TableSchema<'teacher'> = {
  filters: { teacher: (value) => UUID_PATTERN.test(value) },
  sorts: [],
  defaultSort: '',
}

export function TuitionPage() {
  const isAdmin = useIsAdmin()
  const { state, update } = useTableParams(SCHEMA)
  const teacherId = isAdmin ? state.filters.teacher : null
  const overview = useTuitionOverview(teacherId)
  const monthly = useTuitionMonthly(teacherId)
  const teacherName = useTeacherName()
  const staff = useStaffUsers(isAdmin)
  const namesReady = !isAdmin || staff.data !== undefined
  const data = overview.data
  const unsetClasses = data?.classes.filter((c) => c.unset_count > 0).length ?? 0

  return (
    <div className="w-full space-y-6">
      <PageHeader title="Học phí" meta="Tính cả lớp đã kết thúc" back={isAdmin ? undefined : { label: 'Lớp học', to: '/classes' }} />
      {isAdmin && <TeacherFilter value={teacherId} onChange={(id) => update({ filters: { teacher: id } })} />}
      <ErrorNote error={overview.error} fallback="Không tải được học phí." />
      {overview.isPending && <p className="text-muted-foreground text-sm">Đang tải…</p>}
      {data && (
        <div className="space-y-2">
          <TuitionTotalsTiles totals={data.totals} />
          {(data.totals.overpaid !== 0 || data.totals.left_net !== 0) && (
            <p className="text-muted-foreground text-xs">
              Đã thu gồm cả hai loại tiền này, nên Đã thu cộng Còn nợ có thể lớn hơn Phải thu.
            </p>
          )}
          {unsetClasses > 0 && (
            <p className="text-muted-foreground text-sm">
              {unsetClasses} lớp còn học viên chưa có mức học phí, những em đó chưa tính vào Phải thu và Còn nợ.
            </p>
          )}
        </div>
      )}
      <section aria-labelledby="tuition-monthly" className="border-border bg-card min-w-0 rounded-xl border-[1.5px] p-5">
        <h2 id="tuition-monthly" className="text-lg font-semibold">
          Thực thu 12 tháng gần nhất
        </h2>
        <p className="text-muted-foreground mb-4 text-xs">Tiền đóng trừ tiền hoàn, theo ngày đóng.</p>
        <ErrorNote error={monthly.error} fallback="Không tải được số thu từng tháng." />
        {monthly.isPending && <p className="text-muted-foreground text-sm">Đang tải…</p>}
        {monthly.data && <TuitionMonthlyChart months={monthly.data} />}
      </section>
      {data && (
        <>
          <section aria-labelledby="tuition-classes" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="tuition-classes" className="text-lg font-semibold">
                Từng lớp
              </h2>
              <ExportButton
                label="Xuất từng lớp"
                disabled={data.classes.length === 0 || !namesReady}
                run={() => exportTuitionClasses(data.classes, teacherName)}
              />
            </div>
            <TuitionClassTable rows={data.classes} teacherName={teacherName} />
          </section>
          <section aria-labelledby="tuition-debtors" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="tuition-debtors" className="text-lg font-semibold">
                Còn nợ
              </h2>
              <ExportButton
                label="Xuất danh sách còn nợ"
                disabled={data.debtors.length === 0}
                run={() => exportTuitionDebtors(data.debtors)}
              />
            </div>
            <TuitionDebtorTable rows={data.debtors} listKey={teacherId ?? ''} />
          </section>
        </>
      )}
    </div>
  )
}

function TeacherFilter({ value, onChange }: { value: string | null; onChange: (id: string | null) => void }) {
  const { data: staff = [], error } = useStaffUsers(true)
  return (
    <div className="space-y-2">
      <FilterSelect label="Lọc theo giáo viên" value={value ?? ''} onChange={(id) => onChange(id || null)}>
        <option value="">Mọi giáo viên</option>
        {value !== null && !staff.some((u) => u.user_id === value) && <option value={value}>Giáo viên đang lọc</option>}
        {staff.map((u) => (
          <option key={u.user_id} value={u.user_id}>
            {staffName(u)}
          </option>
        ))}
      </FilterSelect>
      <ErrorNote error={error} fallback="Không tải được danh sách giáo viên." />
    </div>
  )
}

function ExportButton({ label, disabled, run }: { label: string; disabled: boolean; run: () => Promise<void> }) {
  const [state, setState] = useState<'idle' | 'running' | 'failed'>('idle')
  const onClick = async () => {
    setState('running')
    try {
      await run()
      setState('idle')
    } catch {
      setState('failed')
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      {state === 'failed' && (
        <p role="alert" className="text-destructive text-sm">
          Không xuất được file. Kiểm tra mạng rồi thử lại.
        </p>
      )}
      <Button variant="outline" size="sm" disabled={disabled || state === 'running'} onClick={() => void onClick()}>
        {state === 'running' ? <Loader2 className="animate-spin" /> : <Download />}
        {label}
      </Button>
    </div>
  )
}
