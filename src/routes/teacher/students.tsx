/**
 * Quản lý học sinh: bảng + thêm một em + dán danh sách + sửa tại chỗ.
 *
 * Học sinh KHÔNG có tài khoản Auth (§4). Hàng ở đây là định danh của một em — và từ
 * khi có link lớp, `full_name` ở đây LÀ thứ em ấy gõ để vào bài. Nên một cái tên gõ
 * lệch dấu không còn là chuyện thẩm mỹ: nó chặn em ấy khỏi buổi thi.
 */
import { useState } from 'react'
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
    <div className="mx-auto w-full max-w-5xl space-y-4">
      <div className="flex items-baseline justify-between">
        <h1 className="text-lg font-semibold">Học sinh</h1>
        {students.data && (
          <p className="text-muted-foreground text-sm">{students.data.length} em</p>
        )}
      </div>

      <StudentBulkImport />

      {/* Thêm một em — vẫn cần, cho trường hợp có em vào lớp muộn. */}
      <form
        onSubmit={submit}
        className="border-border bg-card flex flex-wrap items-end gap-2 rounded-xl border p-4"
      >
        {(
          [
            ['fullName', 'Họ tên', true],
            ['studentCode', 'Mã HS', false],
            ['classLabel', 'Lớp', false],
          ] as const
        ).map(([key, label, required]) => (
          <label key={key} className="min-w-32 flex-1 space-y-1">
            <span className="text-xs font-medium">{label}</span>
            <input
              required={required}
              value={form[key]}
              onChange={(e) => setForm({ ...form, [key]: e.target.value })}
              className="border-border focus-visible:ring-ring w-full rounded-lg border px-3 py-2 text-sm focus-visible:ring-2 focus-visible:outline-none"
            />
          </label>
        ))}
        <button
          type="submit"
          disabled={addStudent.isPending}
          className="bg-primary text-primary-foreground hover:bg-primary/90 rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50"
        >
          Thêm
        </button>
      </form>

      {deleteStudent.isError && (
        <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">
          {deleteStudent.error instanceof Error ? deleteStudent.error.message : 'Xoá thất bại.'}
        </p>
      )}
      {updateStudent.isError && (
        <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">
          {updateStudent.error instanceof Error ? updateStudent.error.message : 'Sửa thất bại.'}
        </p>
      )}

      {students.isPending && <p className="text-muted-foreground text-sm">Đang tải…</p>}
      {students.isError && (
        <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">
          Không tải được danh sách. Tải lại trang.
        </p>
      )}

      {students.data && students.data.length === 0 && (
        <p className="text-muted-foreground py-6 text-center text-sm">
          Chưa có học sinh nào. Dán danh sách lớp ở trên.
        </p>
      )}

      {students.data && students.data.length > 0 && (
        <div className="border-border overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-muted-foreground">
              <tr>
                <th className="p-2 text-left font-medium">Họ tên</th>
                <th className="p-2 text-left font-medium">Mã HS</th>
                <th className="p-2 text-left font-medium">Lớp</th>
                <th className="p-2 text-left font-medium">Luyện tập</th>
                <th className="p-2" />
              </tr>
            </thead>
            <tbody>
              {students.data.map((s) => (
                <StudentRow
                  key={s.id}
                  student={s}
                  busy={updateStudent.isPending}
                  onSave={(edit) => updateStudent.mutate({ id: s.id, ...edit })}
                  onDelete={() => deleteStudent.mutate(s.id)}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
