import { useState } from 'react'
import { Link } from 'react-router-dom'
import { FilterChip } from '@/components/filter-chip'
import { PageHeader } from '@/components/page-header'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ErrorNote } from '@/features/teacher/components/error-note'
import { StudentActions } from '@/features/teacher/components/student-actions'
import { useStudents } from '@/features/teacher/use-students'

export function TeacherStudents() {
  const students = useStudents()
  const [onlyUnassigned, setOnlyUnassigned] = useState(false)
  const all = students.data ?? []
  const unassigned = all.filter((s) => s.class_id === null)
  const shown = onlyUnassigned ? unassigned : all

  return (
    <div className="w-full space-y-4">
      <PageHeader title="Học viên" meta="Thêm học viên mới ở trang của từng lớp." />
      <ErrorNote error={students.error} fallback="Không tải được danh sách. Tải lại trang." />
      {students.isPending && <p className="text-muted-foreground text-sm">Đang tải…</p>}

      {students.data && (
        <>
          <div role="tablist" aria-label="Lọc học viên" className="flex gap-2">
            <FilterChip active={!onlyUnassigned} onClick={() => setOnlyUnassigned(false)}>
              Tất cả ({all.length})
            </FilterChip>
            <FilterChip active={onlyUnassigned} onClick={() => setOnlyUnassigned(true)}>
              Chưa xếp lớp ({unassigned.length})
            </FilterChip>
          </div>

          {shown.length === 0 ? (
            <p className="text-muted-foreground py-6 text-center text-sm">Không có học viên nào.</p>
          ) : (
            <div className="border-border overflow-x-auto rounded-xl border-[1.5px]">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Họ tên</TableHead>
                    <TableHead>Mã HV</TableHead>
                    <TableHead>Lớp</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shown.map((s) => (
                    <TableRow key={s.id}>
                      <TableCell>
                        <Link
                          to={`/teacher/students/${s.id}`}
                          className="text-primary -my-1.5 inline-block py-1.5 text-sm font-medium hover:underline"
                        >
                          {s.full_name}
                        </Link>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{s.student_code ?? '—'}</TableCell>
                      <TableCell className="text-muted-foreground">{s.class_name ?? 'Chưa xếp lớp'}</TableCell>
                      <TableCell className="text-muted-foreground">{s.email ?? '—'}</TableCell>
                      <TableCell>
                        <StudentActions student={s} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </>
      )}
    </div>
  )
}
