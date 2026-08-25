/**
 * Quản lý học sinh: bảng + thêm một em + dán danh sách + sửa tại chỗ.
 *
 * Học sinh KHÔNG có tài khoản Auth (§4). Hàng ở đây là định danh của một em — và từ
 * khi có link lớp, `full_name` ở đây LÀ thứ em ấy gõ để vào bài. Nên một cái tên gõ
 * lệch dấu không còn là chuyện thẩm mỹ: nó chặn em ấy khỏi buổi thi.
 */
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

export function TeacherStudents() {
  const students = useStudents()
  const addStudent = useAddStudent()
  const updateStudent = useUpdateStudent()
  const deleteStudent = useDeleteStudent()
  const [form, setForm] = useState({ fullName: '', studentCode: '', classLabel: '' })

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (form.fullName.trim() === '') return
    addStudent.mutate(
      {
        fullName: form.fullName.trim(),
        studentCode: form.studentCode.trim() || null,
        classLabel: form.classLabel.trim() || null,
      },
      { onSuccess: () => setForm({ fullName: '', studentCode: '', classLabel: '' }) },
    )
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <div className="flex items-baseline justify-between">
        <h1 className="text-lg font-semibold">Học sinh</h1>
        {students.data && (
          <p className="text-sm text-muted-foreground">{students.data.length} em</p>
        )}
      </div>

      <StudentBulkImport />

      {/* Thêm một em — vẫn cần, cho trường hợp có em vào lớp muộn. */}
      <form
        onSubmit={submit}
        className="flex flex-wrap items-end gap-2 rounded-xl border-[1.5px] border-border bg-card p-4"
      >
        {(
          [
            ['fullName', 'Họ tên', true],
            ['studentCode', 'Mã HS', false],
            ['classLabel', 'Lớp', false],
          ] as const
        ).map(([key, label, required]) => (
          <div key={key} className="min-w-32 flex-1 space-y-1">
            <Label htmlFor={`new-student-${key}`} className="text-sm">
              {label}
            </Label>
            <Input
              id={`new-student-${key}`}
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
                <TableHead>Luyện tập</TableHead>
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
