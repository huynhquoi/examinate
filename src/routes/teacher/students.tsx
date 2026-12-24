import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { StudentBulkImport } from '@/features/teacher/components/student-bulk-import'
import { StudentRow } from '@/features/teacher/components/student-row'
import {
  useAddStudent,
  useDeleteStudent,
  useStudents,
  useUpdateStudent,
} from '@/features/teacher/use-students'

const EMPTY_FORM = { fullName: '', studentCode: '', classLabel: '', email: '' }

export function TeacherStudents() {
  const students = useStudents()
  const addStudent = useAddStudent()
  const updateStudent = useUpdateStudent()
  const deleteStudent = useDeleteStudent()
  const [form, setForm] = useState(EMPTY_FORM)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (form.fullName.trim() === '') return
    addStudent.mutate(
      {
        fullName: form.fullName.trim(),
        studentCode: form.studentCode.trim() || null,
        classLabel: form.classLabel.trim() || null,
        email: form.email.trim() || null,
      },
      { onSuccess: () => setForm(EMPTY_FORM) },
    )
  }

  return (
    <div className="w-full space-y-6">
      <div className="flex items-baseline justify-between">
        <h1 className="text-xl font-bold">Học sinh</h1>
        {students.data && (
          <p className="text-xs text-muted-foreground">{students.data.length} em</p>
        )}
      </div>

      <StudentBulkImport />

      <form
        onSubmit={submit}
        className="flex flex-wrap items-end gap-2 rounded-xl border-[1.5px] border-border bg-card p-4"
      >
        {(
          [
            ['fullName', 'Họ tên', true],
            ['studentCode', 'Mã HS', false],
            ['classLabel', 'Lớp', false],
            ['email', 'Email Google', false],
          ] as const
        ).map(([key, label, required]) => (
          <div key={key} className="min-w-32 flex-1 space-y-1">
            <Label htmlFor={`new-student-${key}`} className="text-sm">
              {label}
            </Label>
            <Input
              id={`new-student-${key}`}
              type={key === 'email' ? 'email' : 'text'}
              required={required}
              value={form[key]}
              onChange={(e) => setForm({ ...form, [key]: e.target.value })}
            />
          </div>
        ))}
        <Button type="submit" disabled={addStudent.isPending}>
          <Plus />
          Thêm
        </Button>
      </form>

      {addStudent.isError && (
        <p role="alert" className="rounded-lg bg-destructive/10 p-4 text-sm text-destructive">
          {addStudent.error instanceof Error ? addStudent.error.message : 'Thêm thất bại.'}
        </p>
      )}
      {deleteStudent.isError && (
        <p className="rounded-lg bg-destructive/10 p-4 text-sm text-destructive">
          {deleteStudent.error instanceof Error ? deleteStudent.error.message : 'Xoá thất bại.'}
        </p>
      )}
      {updateStudent.isError && (
        <p className="rounded-lg bg-destructive/10 p-4 text-sm text-destructive">
          {updateStudent.error instanceof Error ? updateStudent.error.message : 'Sửa thất bại.'}
        </p>
      )}

      {students.isPending && <p className="text-sm text-muted-foreground">Đang tải…</p>}
      {students.isError && (
        <p className="rounded-lg bg-destructive/10 p-4 text-sm text-destructive">
          Không tải được danh sách. Tải lại trang.
        </p>
      )}

      {students.data && students.data.length === 0 && (
        <p className="py-6 text-center text-sm text-muted-foreground">
          Chưa có học sinh nào. Dán danh sách lớp ở trên.
        </p>
      )}

      {students.data && students.data.length > 0 && (
        <div className="overflow-hidden rounded-xl border-[1.5px] border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Họ tên</TableHead>
                <TableHead>Mã HS</TableHead>
                <TableHead>Lớp</TableHead>
                <TableHead>Email</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {students.data.map((s) => (
                <StudentRow
                  key={s.id}
                  student={s}
                  busy={updateStudent.isPending}
                  onSave={(edit) => updateStudent.mutate({ id: s.id, ...edit })}
                  onDelete={() => deleteStudent.mutate(s.id)}
                />
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  )
}
