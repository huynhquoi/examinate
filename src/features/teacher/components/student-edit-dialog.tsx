import { useState } from 'react'
import { DialogFrame } from '@/components/dialog-frame'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { classLabel, useClasses } from '../use-classes'
import { useEditStudent, type StudentSummary } from '../use-students'
import { ErrorNote } from './error-note'

type Props = { student: StudentSummary; onClose: () => void }

export function StudentEditDialog({ student, onClose }: Props) {
  const [fullName, setFullName] = useState(student.full_name)
  const [studentCode, setStudentCode] = useState(student.student_code ?? '')
  const [classId, setClassId] = useState(student.class_id ?? '')
  const classes = useClasses()
  const edit = useEditStudent()

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (fullName.trim() === '' || edit.isPending) return
    edit.mutate(
      {
        studentId: student.id,
        fields: { fullName: fullName.trim(), studentCode: studentCode.trim() || null },
        moveToClassId: classId !== '' && classId !== student.class_id ? classId : null,
      },
      { onSuccess: onClose },
    )
  }

  return (
    <DialogFrame open onOpenChange={(open) => !open && onClose()} title={`Sửa: ${student.full_name}`}>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="student-name">Họ tên</Label>
          <Input id="student-name" required maxLength={120} value={fullName} onChange={(e) => setFullName(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="student-code">Mã học viên</Label>
          <Input id="student-code" maxLength={60} value={studentCode} onChange={(e) => setStudentCode(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="student-class">Lớp</Label>
          <select
            id="student-class"
            value={classId}
            onChange={(e) => setClassId(e.target.value)}
            disabled={classes.data === undefined}
            className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-60 pointer-coarse:h-11 pointer-coarse:text-base"
          >
            {student.class_id === null && <option value="">Chưa xếp lớp</option>}
            {(classes.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {classLabel(c)}
              </option>
            ))}
          </select>
        </div>
        <ErrorNote error={edit.error ?? classes.error} fallback="Lưu thất bại." />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Huỷ
          </Button>
          <Button type="submit" disabled={fullName.trim() === '' || edit.isPending}>
            {edit.isPending ? 'Đang lưu…' : 'Lưu'}
          </Button>
        </div>
      </form>
    </DialogFrame>
  )
}
